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

export type Unidad = 'pieza' | 'kilo';

export const UNIDADES = {
  pieza: { uno: 'pieza', varios: 'piezas' },
  kilo: { uno: 'kilo', varios: 'kilos' },
} as const;

/** La unidad se reconoce por el nombre de la presentación. Caja, paquete o cualquier otro se cuenta entero, como la pieza. */
export const unidadDe = (presentacion: string): Unidad => (/^kilo/i.test(presentacion.trim()) ? 'kilo' : 'pieza');

type Forma = Pick<Presentacion, 'nombre' | 'factor'>;

/** En qué se cuenta el stock del producto */
export const unidadStock = (formas: Forma[]): Unidad =>
  formas.some((f) => f.factor === 1 && unidadDe(f.nombre) === 'kilo') ? 'kilo' : 'pieza';

/** Si algo se vende suelto (0.05 de una cajetilla), su stock sí puede llevar fracciones */
export const stockEntero = (formas: Forma[]) =>
  formas.every((f) => unidadDe(f.nombre) === 'pieza' && Number.isInteger(f.factor));

export const noSeParte = (nombre: string) => `"${nombre}" se cuenta entero: escribe una cantidad como 1 o 2`;
