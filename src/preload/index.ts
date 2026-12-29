import { contextBridge, ipcRenderer } from 'electron';
import type { Api, Respuesta } from '../compartido/api';

async function pedir<T>(canal: string, ...args: unknown[]): Promise<T> {
  const r = (await ipcRenderer.invoke(canal, ...args)) as Respuesta;
  if (!r.ok) throw new Error(r.mensaje);
  return r.valor as T;
}

const api: Api = {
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
    crear: (nombre) => pedir('usuarios:crear', nombre),
  },
  caja: {
    turno: () => pedir('caja:turno'),
    abrir: (datos) => pedir('caja:abrir', datos),
    cerrar: (contado) => pedir('caja:cerrar', contado),
  },
  ventas: {
    cobrar: (ticket) => pedir('ventas:cobrar', ticket),
    recientes: () => pedir('ventas:recientes'),
    cancelar: (id) => pedir('ventas:cancelar', id),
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
  respaldo: {
    estado: () => pedir('respaldo:estado'),
    elegirCarpeta: () => pedir('respaldo:elegirCarpeta'),
    respaldarAhora: () => pedir('respaldo:ahora'),
    restaurar: () => pedir('respaldo:restaurar'),
  },
};

contextBridge.exposeInMainWorld('api', api);
