import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { join } from 'node:path';
import { z } from 'zod';
import type { Respuesta } from '../compartido/api.ts';
import { formatoPesos } from '../compartido/dinero.ts';
import { abrirBase } from './base.ts';
import * as caja from './caja.ts';
import * as compras from './compras.ts';
import * as inventario from './inventario.ts';
import * as productos from './productos.ts';
import * as reportes from './reportes.ts';
import { crearServicioRespaldo } from './servicioRespaldo.ts';
import { sugerir } from './sugerencias.ts';
import * as ventas from './ventas.ts';

const UNA_HORA = 60 * 60 * 1000;

function crearVentana() {
  const ventana = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 760,
    minHeight: 520,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // electron-vite define esta variable solo en desarrollo
  const urlDesarrollo = process.env['ELECTRON_RENDERER_URL'];
  if (urlDesarrollo) void ventana.loadURL(urlDesarrollo);
  else void ventana.loadFile(join(import.meta.dirname, '../renderer/index.html'));
  return ventana;
}

/** Registra una función para la interfaz y convierte sus errores en un mensaje legible. */
function atender(canal: string, fn: (...args: unknown[]) => unknown) {
  ipcMain.handle(canal, async (_evento, ...args: unknown[]): Promise<Respuesta> => {
    try {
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

  const Codigo = z.string().max(100);
  atender('productos:listar', () => productos.listar(base));
  atender('productos:buscar', (c) => productos.buscar(base, Codigo.parse(c)));
  atender('productos:sugerir', (c) => sugerir(Codigo.parse(c)));
  atender('productos:guardar', (d) => productos.guardar(base, d));
  atender('productos:codigoInterno', (usados) => productos.codigoInterno(base, z.array(Codigo).parse(usados)));
  atender('productos:porNombre', (t) => productos.porNombre(base, z.string().max(200).parse(t)));

  atender('usuarios:listar', () => caja.listarUsuarios(base));
  atender('usuarios:crear', (n) => caja.crearUsuario(base, n));
  atender('caja:turno', () => caja.turnoAbierto(base));
  atender('caja:abrir', (d) => caja.abrirTurno(base, d));
  atender('caja:cerrar', (c) => caja.cerrarTurno(base, c));

  atender('ventas:cobrar', (t) => ventas.cobrar(base, t));
  atender('ventas:recientes', () => ventas.recientes(base));
  atender('ventas:cancelar', async (dato) => {
    const venta = ventas.obtener(base, z.string().parse(dato));
    const { response } = await dialog.showMessageBox(ventana, {
      type: 'warning',
      message: `¿Cancelar la venta de ${formatoPesos(venta.total)}?`,
      detail:
        (venta.metodoPago === 'efectivo'
          ? 'Devuelve ese efectivo de la caja.'
          : 'Haz también la devolución en la terminal o en el banco: la app no la hace.') +
        ' Los productos regresan al stock.',
      buttons: ['No cancelar', 'Cancelar venta'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (response !== 1) return false;
    ventas.cancelar(base, venta.id);
    return true;
  });

  atender('proveedores:listar', () => compras.listarProveedores(base));
  atender('proveedores:guardar', (d) => compras.guardarProveedor(base, d));
  atender('compras:registrar', (d) => compras.registrar(base, d));
  atender('compras:recientes', () => compras.recientes(base));
  atender('inventario:ajustar', (d) => inventario.ajustar(base, d));
  atender('inventario:movimientos', (id) => inventario.movimientos(base, z.number().int().parse(id)));
  atender('reportes:productos', () => reportes.productos(base));

  const respaldo = crearServicioRespaldo({
    carpetaDatos,
    rutaBase,
    base: () => base,
    cambiarBase: (b) => (base = b),
    ventana: () => ventana,
  });
  atender('respaldo:estado', respaldo.estado);
  atender('respaldo:elegirCarpeta', respaldo.elegirCarpeta);
  atender('respaldo:ahora', respaldo.ahora);
  atender('respaldo:restaurar', respaldo.restaurar);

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
