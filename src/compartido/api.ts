import type { Corte, CorteCerrado, DatosRetiro, Ticket, TurnoCerrado, Venta } from './caja';
import type { Compra, DatosAjuste, DatosCompra, DatosProveedor, Movimiento, Proveedor } from './compras';
import type { Importacion, Revision } from './importacion';
import type { ConfigTicket, PedidoTicket } from './impresion';
import type { DatosProducto, Producto } from './producto';
import type { Reporte } from './reportes';
import type { DatosDueno, DatosUsuario, EstadoAcceso, Sesion, Usuario } from './usuario';

// Contrato entre la interfaz y el proceso principal.
// La interfaz solo puede pedir lo que aparece aquí.
export type EstadoRespaldo = {
  carpeta: string | null;
  ultimo: { archivo: string; fecha: string } | null;
  /** Por qué falló el último intento, o null si no falló */
  error: string | null;
};

export type Api = {
  acceso: {
    estado: () => Promise<EstadoAcceso>;
    /** Solo funciona mientras no haya un dueño con PIN */
    crearDueno: (datos: DatosDueno) => Promise<Sesion>;
    entrar: (datos: { usuarioId: number; pin: string }) => Promise<Sesion>;
    salir: () => Promise<void>;
  };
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
    guardar: (datos: DatosUsuario) => Promise<Usuario>;
  };
  caja: {
    /** El turno abierto, o null si hay que abrir uno */
    turno: () => Promise<Corte | null>;
    abrir: (fondo: number) => Promise<Corte>;
    cerrar: (contado: number) => Promise<CorteCerrado>;
    /** Los retiros devuelven el turno ya actualizado */
    retirar: (datos: DatosRetiro & { pinDueno: string }) => Promise<Corte>;
    anularRetiro: (id: number) => Promise<Corte>;
    /** Los 100 turnos cerrados más recientes */
    cerrados: () => Promise<TurnoCerrado[]>;
  };
  ventas: {
    cobrar: (ticket: Ticket) => Promise<{ repetida: boolean; total: number }>;
    recientes: () => Promise<Venta[]>;
    cancelar: (datos: { id: string; pinDueno: string }) => Promise<void>;
  };
  impresion: {
    config: () => Promise<{ actual: ConfigTicket | null; impresoras: string[] }>;
    guardar: (datos: ConfigTicket) => Promise<void>;
    ticket: (datos: PedidoTicket) => Promise<void>;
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
  importacion: {
    /** Nombre del archivo guardado, o null si se canceló */
    plantilla: () => Promise<string | null>;
    /** Pide el archivo y lo revisa sin guardar nada; null si se canceló */
    revisar: () => Promise<Revision | null>;
    /** Guarda lo que se revisó, después de respaldar la base */
    importar: () => Promise<Importacion>;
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
