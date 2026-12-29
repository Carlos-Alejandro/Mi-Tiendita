import type { Corte, CorteCerrado, Ticket, Usuario, Venta } from './caja';
import type { Compra, DatosAjuste, DatosCompra, DatosProveedor, Movimiento, Proveedor } from './compras';
import type { DatosProducto, Producto } from './producto';
import type { Reporte } from './reportes';

// Contrato entre la interfaz y el proceso principal.
// La interfaz solo puede pedir lo que aparece aquí.
export type EstadoRespaldo = {
  carpeta: string | null;
  ultimo: { archivo: string; fecha: string } | null;
  /** Por qué falló el último intento, o null si no falló */
  error: string | null;
};

export type Api = {
  productos: {
    listar: () => Promise<Producto[]>;
    buscar: (codigo: string) => Promise<{ producto: Producto; presentacionId: number } | null>;
    sugerir: (codigo: string) => Promise<{ nombre: string; marca: string | null } | null>;
    guardar: (datos: DatosProducto) => Promise<Producto>;
    porNombre: (texto: string) => Promise<Producto[]>;
    /** `usados`: códigos que ya están en pantalla y aún no se guardan */
    codigoInterno: (usados: string[]) => Promise<string>;
  };
  usuarios: {
    listar: () => Promise<Usuario[]>;
    crear: (nombre: string) => Promise<Usuario>;
  };
  caja: {
    /** El turno abierto, o null si hay que abrir uno */
    turno: () => Promise<Corte | null>;
    abrir: (datos: { usuarioId: number; fondo: number }) => Promise<Corte>;
    cerrar: (contado: number) => Promise<CorteCerrado>;
  };
  ventas: {
    cobrar: (ticket: Ticket) => Promise<{ repetida: boolean; total: number }>;
    recientes: () => Promise<Venta[]>;
    /** true si se canceló; false si la persona se arrepintió */
    cancelar: (id: string) => Promise<boolean>;
  };
  proveedores: {
    listar: () => Promise<Proveedor[]>;
    guardar: (datos: DatosProveedor) => Promise<Proveedor>;
  };
  compras: {
    registrar: (datos: DatosCompra) => Promise<{ id: number }>;
    recientes: () => Promise<Compra[]>;
  };
  inventario: {
    /** Devuelve el stock que queda */
    ajustar: (datos: DatosAjuste) => Promise<number>;
    movimientos: (productoId: number) => Promise<Movimiento[]>;
  };
  reportes: {
    productos: () => Promise<Reporte>;
  };
  respaldo: {
    estado: () => Promise<EstadoRespaldo>;
    elegirCarpeta: () => Promise<EstadoRespaldo>;
    respaldarAhora: () => Promise<EstadoRespaldo>;
    /** true si se restauró; false si se canceló */
    restaurar: () => Promise<boolean>;
  };
};

export type Respuesta = { ok: true; valor: unknown } | { ok: false; mensaje: string };
