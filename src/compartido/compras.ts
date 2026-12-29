import { z } from 'zod';

const dias = (mensaje: string, minimo: number) => z.number(mensaje).int(mensaje).min(minimo, mensaje).max(365, mensaje);

export const DatosProveedor = z.object({
  id: z.number().int().positive().optional(),
  nombre: z.string().trim().min(1, 'Falta el nombre del proveedor').max(120),
  telefono: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((v) => v || null),
  diasEntrega: dias('Escribe en días completos cuánto tarda en llegar', 0),
  diasEntrePedidos: dias('Escribe en días completos cada cuánto le compras', 1),
});
export type DatosProveedor = z.input<typeof DatosProveedor>;

export type Proveedor = {
  id: number;
  nombre: string;
  telefono: string | null;
  diasEntrega: number;
  diasEntrePedidos: number;
};

const Cantidad = z.number('Escribe la cantidad').max(99999, 'La cantidad es demasiado grande');

export const DatosCompra = z.object({
  proveedorId: z.number().int().nullable(),
  renglones: z
    .array(
      z.object({
        codigo: z.string().min(1),
        /** Cuántas presentaciones llegaron: 2 cajas, no 48 piezas */
        cantidad: Cantidad.positive('La cantidad debe ser mayor que cero'),
        /** Centavos por presentación, con IVA */
        costo: z.number('Escribe el costo').nonnegative('El costo no puede ser negativo'),
      }),
    )
    .min(1, 'Agrega al menos un producto'),
});
export type DatosCompra = z.infer<typeof DatosCompra>;

export type Compra = {
  id: number;
  proveedor: string | null;
  creadaEn: string;
  total: number;
  /** Cantidad en piezas o kilos y costo por pieza o kilo */
  articulos: { nombre: string; cantidad: number; costo: number }[];
};

export const DatosAjuste = z.object({
  productoId: z.number().int(),
  motivo: z.string().trim().max(120).default(''),
  ajuste: z.discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('merma'), perdido: Cantidad.positive('Lo perdido debe ser mayor que cero') }),
    z.object({ tipo: z.literal('conteo'), contado: Cantidad.nonnegative('El conteo no puede ser negativo') }),
  ]),
});
export type DatosAjuste = z.input<typeof DatosAjuste>;

export type Movimiento = {
  id: number;
  tipo: 'venta' | 'compra' | 'cancelacion' | 'merma' | 'ajuste';
  cantidad: number;
  /** Motivo escrito a mano; null en ventas, cancelaciones y compras */
  motivo: string | null;
  creadoEn: string;
};
