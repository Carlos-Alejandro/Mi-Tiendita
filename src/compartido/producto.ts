import { z } from 'zod';
import { normalizar } from './codigo.ts';

const opcional = z
  .string()
  .trim()
  .max(120)
  .nullish()
  .transform((v) => v || null);

export const DatosPresentacion = z.object({
  id: z.number().int().positive().optional(),
  codigo: z
    .string()
    .transform(normalizar)
    .pipe(z.string().regex(/^[^\s]{1,48}$/, 'Falta el código de barras o tiene espacios')),
  nombre: z.string().trim().min(1, 'Falta el nombre de la presentación').max(60),
  factor: z.number('Escribe cuántas piezas o kilos trae').positive('Debe traer más de cero'),
  precioVenta: z
    .number('Falta el precio de venta')
    .int('El precio no puede tener fracciones de centavo')
    .positive('El precio debe ser mayor que cero'),
});

export const DatosProducto = z.object({
  id: z.number().int().positive().optional(),
  nombre: z.string().trim().min(1, 'Falta el nombre del producto').max(120),
  marca: opcional,
  categoria: opcional,
  proveedorId: z.number().int().positive().nullable().default(null),
  /** Centavos por pieza o kilo, con IVA incluido, igual que el precio de venta */
  costo: z.number('Falta el costo').nonnegative('El costo no puede ser negativo'),
  /** Solo cuenta en el alta; después el stock cambia con movimientos */
  stockInicial: z.number('Falta el stock inicial').nonnegative('El stock no puede ser negativo').default(0),
  activo: z.boolean().default(true),
  presentaciones: z.array(DatosPresentacion).min(1, 'Agrega al menos un código de barras'),
});

export type DatosProducto = z.input<typeof DatosProducto>;

export type Presentacion = {
  id: number;
  codigo: string;
  nombre: string;
  factor: number;
  precioVenta: number;
};

export type Producto = {
  id: number;
  nombre: string;
  marca: string | null;
  categoria: string | null;
  proveedorId: number | null;
  stock: number;
  costo: number;
  activo: boolean;
  presentaciones: Presentacion[];
};

/** Lo que va por peso se reconoce por el nombre de su presentación */
export const esKilo = (presentacion: string) => /^kilo/i.test(presentacion.trim());
