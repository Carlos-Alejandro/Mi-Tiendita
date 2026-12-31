import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { z } from 'zod';
import type { Respuesta } from '../compartido/api.ts';
import { TITULOS } from '../compartido/importacion.ts';
import { PedidoTicket } from '../compartido/impresion.ts';
import type { Producto } from '../compartido/producto.ts';
import { Pin, type Sesion } from '../compartido/usuario.ts';
import { abrirBase } from './base.ts';
import * as caja from './caja.ts';
import * as compras from './compras.ts';
import { escribirExcel, leerExcel } from './excel.ts';
import * as importar from './importar.ts';
import * as impresion from './impresion.ts';
import * as inventario from './inventario.ts';
import * as productos from './productos.ts';
import * as reportes from './reportes.ts';
import { crearServicioRespaldo } from './servicioRespaldo.ts';
import { sugerir } from './sugerencias.ts';
import * as usuarios from './usuarios.ts';
import * as ventas from './ventas.ts';

const UNA_HORA = 60 * 60 * 1000;

function crearVentana() {
  // Los recorridos automáticos la abren fuera de la pantalla y sin foco, para no estorbar a quien usa la PC
  const enPrueba = !!process.env['TIENDITA_PRUEBA'];
  const ventana = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 960,
    minHeight: 600,
    autoHideMenuBar: true,
    show: !enPrueba,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (enPrueba) {
    ventana.setPosition(-20000, 0);
    ventana.showInactive();
  }

  // electron-vite define esta variable solo en desarrollo
  const urlDesarrollo = process.env['ELECTRON_RENDERER_URL'];
  if (urlDesarrollo) void ventana.loadURL(urlDesarrollo);
  else void ventana.loadFile(join(import.meta.dirname, '../renderer/index.html'));
  return ventana;
}

/** Quién puede pedir algo: cualquiera antes de entrar, quien ya entró, o solo el dueño */
type Permiso = 'libre' | 'sesion' | 'dueno';
let quien: () => Sesion;

/** Registra una función para la interfaz y convierte sus errores en un mensaje legible. */
function atender(canal: string, permiso: Permiso, fn: (...args: unknown[]) => unknown) {
  ipcMain.handle(canal, async (_evento, ...args: unknown[]): Promise<Respuesta> => {
    try {
      if (permiso !== 'libre' && quien().rol !== 'dueno' && permiso === 'dueno') {
        throw new Error('Solo el dueño puede hacer esto');
      }
      return { ok: true, valor: await fn(...args) };
    } catch (error) {
      if (error instanceof z.ZodError) return { ok: false, mensaje: error.issues[0]?.message ?? 'Datos inválidos' };
      console.error(canal, error);
      return { ok: false, mensaje: error instanceof Error ? error.message : String(error) };
    }
  });
}

async function iniciar() {
  await app.whenReady();
  const carpetaDatos = app.getPath('userData');
  const rutaBase = join(carpetaDatos, 'tiendita.db');
  let base = abrirBase(rutaBase);
  app.on('will-quit', () => base.close());

  // Solo se guarda quién es: su rol se consulta en cada petición, por si cambió
  let sesionId: number | null = null;
  const sesion = () => (sesionId === null ? null : usuarios.sesionDe(base, sesionId));
  quien = () => {
    const s = sesion();
    if (!s) throw new Error('Entra con tu PIN');
    return s;
  };
  const iniciarSesion = (s: Sesion) => {
    sesionId = s.id;
    return s;
  };
  /** Un cajero no debe recibir el costo, aunque la pantalla no lo muestre */
  const visible = (p: Producto): Producto => (quien().rol === 'dueno' ? p : { ...p, costo: 0 });

  atender('acceso:estado', 'libre', () => {
    const turno = caja.turnoAbierto(base);
    return {
      sesion: sesion(),
      ...usuarios.estado(base),
      tienda: impresion.leerConfig(carpetaDatos)?.tienda ?? null,
      turno: turno && { cajero: turno.cajero, abiertoEn: turno.abiertoEn },
    };
  });
  atender('acceso:crearDueno', 'libre', (d) => iniciarSesion(usuarios.crearDueno(base, d)));
  atender('acceso:entrar', 'libre', (d) => iniciarSesion(usuarios.entrar(base, d)));
  atender('acceso:salir', 'libre', () => void (sesionId = null));

  const Codigo = z.string().max(100);
  atender('productos:listar', 'dueno', () => productos.listar(base));
  atender('productos:buscar', 'sesion', (c) => {
    const h = productos.buscar(base, Codigo.parse(c));
    return h && { ...h, producto: visible(h.producto) };
  });
  atender('productos:sugerir', 'dueno', (c) => sugerir(Codigo.parse(c)));
  atender('productos:guardar', 'dueno', (d) => productos.guardar(base, d));
  atender('productos:codigoInterno', 'dueno', (usados) => productos.codigoInterno(base, z.array(Codigo).parse(usados)));
  atender('productos:porNombre', 'sesion', (t) => productos.porNombre(base, z.string().max(200).parse(t)).map(visible));

  atender('usuarios:listar', 'dueno', () => usuarios.listar(base));
  atender('usuarios:guardar', 'dueno', (d) => usuarios.guardar(base, d));
  atender('caja:turno', 'sesion', () => caja.turnoAbierto(base));
  atender('caja:abrir', 'sesion', (fondo) => caja.abrirTurno(base, { usuarioId: quien().id, fondo }));
  atender('caja:cerrar', 'sesion', (c) => {
    // El dueño puede cerrarlo si la persona se fue sin hacerlo
    if (quien().rol !== 'dueno') caja.exigirTurnoPropio(base, quien());
    return caja.cerrarTurno(base, c);
  });
  atender('caja:retirar', 'sesion', (d) => {
    const { pinDueno, ...retiro } = z.looseObject({ pinDueno: Pin }).parse(d);
    caja.exigirTurnoPropio(base, quien());
    usuarios.exigirPinDeDueno(base, pinDueno);
    return caja.retirar(base, retiro);
  });
  atender('caja:cerrados', 'dueno', () => caja.turnosCerrados(base));
  atender('caja:anularRetiro', 'sesion', (id) => {
    caja.exigirTurnoPropio(base, quien());
    return caja.anularRetiro(base, id);
  });

  atender('ventas:cobrar', 'sesion', (t) => {
    caja.exigirTurnoPropio(base, quien());
    return ventas.cobrar(base, t);
  });
  atender('ventas:recientes', 'sesion', () => ventas.recientes(base, quien().rol === 'dueno' ? undefined : quien().id));
  atender('ventas:cancelar', 'sesion', (d) => {
    const { id, pinDueno } = z.object({ id: z.string(), pinDueno: Pin }).parse(d);
    usuarios.exigirPinDeDueno(base, pinDueno);
    ventas.cancelar(base, id);
  });

  atender('impresion:config', 'dueno', async () => ({
    actual: impresion.leerConfig(carpetaDatos),
    impresoras: await impresion.impresoras(ventana),
  }));
  atender('impresion:guardar', 'dueno', (d) => impresion.guardarConfig(carpetaDatos, d));
  atender('impresion:ticket', 'sesion', async (d) => {
    const { ventaId, recibido } = PedidoTicket.parse(d);
    const venta = ventas.obtener(base, ventaId);
    const yo = quien();
    if (yo.rol !== 'dueno' && venta.usuarioId !== yo.id) throw new Error('Solo puedes imprimir tus ventas');
    await impresion.imprimir(ventana, impresion.leerConfig(carpetaDatos), venta, recibido);
  });

  atender('proveedores:listar', 'dueno', () => compras.listarProveedores(base));
  atender('proveedores:guardar', 'dueno', (d) => compras.guardarProveedor(base, d));
  atender('compras:registrar', 'dueno', (d) => compras.registrar(base, d));
  atender('compras:recientes', 'dueno', () => compras.recientes(base));
  atender('inventario:ajustar', 'dueno', (d) => inventario.ajustar(base, d));
  atender('inventario:movimientos', 'dueno', (id) => inventario.movimientos(base, z.number().int().parse(id)));
  atender('reportes:productos', 'dueno', () => reportes.productos(base));

  const respaldo = crearServicioRespaldo({
    carpetaDatos,
    rutaBase,
    base: () => base,
    cambiarBase: (b) => (base = b),
    ventana: () => ventana,
  });
  atender('respaldo:estado', 'dueno', respaldo.estado);
  atender('respaldo:elegirCarpeta', 'dueno', respaldo.elegirCarpeta);
  atender('respaldo:ahora', 'dueno', respaldo.ahora);
  atender('respaldo:restaurar', 'dueno', async () => {
    const restaurado = await respaldo.restaurar();
    // Los usuarios y sus PIN también vienen del respaldo: hay que entrar de nuevo
    if (restaurado) sesionId = null;
    return restaurado;
  });

  const EXCEL = [{ name: 'Libro de Excel', extensions: ['xlsx'] }];
  // Se importa exactamente lo que se revisó, aunque el archivo cambie entre tanto
  let revisadas: ReturnType<typeof leerExcel> | null = null;
  atender('importacion:plantilla', 'dueno', async () => {
    const r = await dialog.showSaveDialog(ventana, { defaultPath: 'Productos.xlsx', filters: EXCEL });
    if (r.canceled) return null;
    writeFileSync(r.filePath, escribirExcel([TITULOS]));
    return basename(r.filePath);
  });
  atender('importacion:revisar', 'dueno', async () => {
    const r = await dialog.showOpenDialog(ventana, {
      title: 'Elige el Excel con tus productos',
      filters: EXCEL,
      properties: ['openFile'],
    });
    const [ruta] = r.filePaths;
    if (r.canceled || !ruta) return null;
    revisadas = null;
    const filas = leerExcel(readFileSync(ruta));
    const revision = importar.revisar(base, filas);
    revisadas = filas;
    return { archivo: basename(ruta), ...revision };
  });
  atender('importacion:importar', 'dueno', async () => {
    if (!revisadas) throw new Error('Primero elige el archivo');
    const filas = revisadas;
    revisadas = null;
    const copia = await respaldo.antesDeImportar();
    return { importados: importar.importar(base, filas), copia };
  });

  await respaldo.diario();
  // Por si la app se queda abierta de un día para otro
  setInterval(() => void respaldo.diario(), UNA_HORA);

  const ventana = crearVentana();
}

app.on('window-all-closed', () => app.quit());

// Una sola copia abierta: dos ventanas no deben usar la misma base a la vez
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [ventana] = BrowserWindow.getAllWindows();
    if (ventana?.isMinimized()) ventana.restore();
    ventana?.focus();
  });
  iniciar().catch((error: unknown) => {
    dialog.showErrorBox('No se pudo abrir Mi Tiendita', String(error));
    app.quit();
  });
}
