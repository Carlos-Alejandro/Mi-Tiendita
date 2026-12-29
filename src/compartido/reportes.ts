/** Días de ventas que se toman en cuenta */
export const PERIODO = 30;
/** Días extra de existencias por si el proveedor se atrasa */
export const COLCHON = 2;

export type ReporteProducto = {
  id: number;
  nombre: string;
  activo: boolean;
  proveedor: string | null;
  telefono: string | null;
  stock: number;
  /** Centavos por pieza o kilo, hoy */
  costo: number;
  piezas: number;
  /** Centavos cobrados y ganados en el periodo */
  ingreso: number;
  ganancia: number;
  /** null si no hubo ventas */
  margen: number | null;
  diasParaAgotarse: number | null;
  comprarYa: boolean;
  sugerido: number;
};

export type Reporte = {
  /** Días desde la primera venta; null si no hay ninguna */
  diasConVentas: number | null;
  productos: ReporteProducto[];
};
