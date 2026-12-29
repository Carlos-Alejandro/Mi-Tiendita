import type { DatosProducto, Producto } from './producto';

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
    codigoInterno: () => Promise<string>;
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
