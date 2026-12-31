/** Títulos de la plantilla, en el orden de sus columnas */
export const TITULOS = ['Código', 'Nombre', 'Se vende por', 'Costo con IVA', 'Precio con IVA', 'Stock', 'Marca', 'Categoría'];

export type RenglonConProblema = { fila: number; nombre: string; mensaje: string };

export type Revision = {
  archivo: string;
  nuevos: number;
  /** Su código ya existe, o no traen código y su nombre ya existe: se dejan como están */
  yaRegistrados: number;
  sinStock: number;
  /** Productos nuevos cuyo código recuperó los ceros iniciales que Excel quita */
  cerosRecuperados: number;
  /** Estos no se importan */
  errores: RenglonConProblema[];
  /** Estos sí se importan, pero conviene revisarlos */
  avisos: RenglonConProblema[];
  muestra: { codigo: string | null; nombre: string; unidad: string; costo: number; precioVenta: number; stock: number }[];
};

export type Importacion = { importados: number; copia: string };
