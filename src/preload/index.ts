import { contextBridge, ipcRenderer } from 'electron';
import type { Api, Respuesta } from '../compartido/api';

async function pedir<T>(canal: string, ...args: unknown[]): Promise<T> {
  const r = (await ipcRenderer.invoke(canal, ...args)) as Respuesta;
  if (!r.ok) throw new Error(r.mensaje);
  return r.valor as T;
}

const api: Api = {
  acceso: {
    estado: () => pedir('acceso:estado'),
    crearDueno: (datos) => pedir('acceso:crearDueno', datos),
    entrar: (datos) => pedir('acceso:entrar', datos),
    salir: () => pedir('acceso:salir'),
  },
  productos: {
    listar: () => pedir('productos:listar'),
    buscar: (codigo) => pedir('productos:buscar', codigo),
    sugerir: (codigo) => pedir('productos:sugerir', codigo),
    guardar: (datos) => pedir('productos:guardar', datos),
    porNombre: (texto) => pedir('productos:porNombre', texto),
    codigoInterno: (usados) => pedir('productos:codigoInterno', usados),
  },
  usuarios: {
    listar: () => pedir('usuarios:listar'),
    guardar: (datos) => pedir('usuarios:guardar', datos),
  },
  caja: {
    turno: () => pedir('caja:turno'),
    abrir: (fondo) => pedir('caja:abrir', fondo),
    cerrar: (contado) => pedir('caja:cerrar', contado),
    retirar: (datos) => pedir('caja:retirar', datos),
    anularRetiro: (id) => pedir('caja:anularRetiro', id),
    cerrados: () => pedir('caja:cerrados'),
  },
  ventas: {
    cobrar: (ticket) => pedir('ventas:cobrar', ticket),
    recientes: () => pedir('ventas:recientes'),
    cancelar: (datos) => pedir('ventas:cancelar', datos),
  },
  impresion: {
    config: () => pedir('impresion:config'),
    guardar: (datos) => pedir('impresion:guardar', datos),
    ticket: (datos) => pedir('impresion:ticket', datos),
  },
  proveedores: {
    listar: () => pedir('proveedores:listar'),
    guardar: (datos) => pedir('proveedores:guardar', datos),
  },
  compras: {
    registrar: (datos) => pedir('compras:registrar', datos),
    recientes: () => pedir('compras:recientes'),
  },
  inventario: {
    ajustar: (datos) => pedir('inventario:ajustar', datos),
    movimientos: (productoId) => pedir('inventario:movimientos', productoId),
  },
  reportes: {
    productos: () => pedir('reportes:productos'),
  },
  importacion: {
    plantilla: () => pedir('importacion:plantilla'),
    revisar: () => pedir('importacion:revisar'),
    importar: () => pedir('importacion:importar'),
  },
  respaldo: {
    estado: () => pedir('respaldo:estado'),
    elegirCarpeta: () => pedir('respaldo:elegirCarpeta'),
    respaldarAhora: () => pedir('respaldo:ahora'),
    restaurar: () => pedir('respaldo:restaurar'),
  },
};

contextBridge.exposeInMainWorld('api', api);
