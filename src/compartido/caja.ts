import { z } from 'zod';

export const METODOS = ['efectivo', 'tarjeta', 'transferencia'] as const;
export type Metodo = (typeof METODOS)[number];

export const Ticket = z.object({
  /** Lo genera la caja al empezar el ticket: repetirlo no duplica la venta */
  id: z.uuid(),
  /** Centavos que vio quien cobra */
  totalVisto: z.number().int().nonnegative(),
  metodoPago: z.enum(METODOS),
  renglones: z
    .array(
      z.object({
        codigo: z.string().min(1),
        cantidad: z.number().positive('La cantidad debe ser mayor que cero').max(9999, 'La cantidad es demasiado grande'),
      }),
    )
    .min(1, 'El ticket está vacío'),
});
export type Ticket = z.infer<typeof Ticket>;

/** Mismo cálculo en la pantalla y al cobrar, para que los totales coincidan */
export const importe = (precioVenta: number, cantidad: number) => Math.round(precioVenta * cantidad);

export type Corte = {
  id: number;
  usuarioId: number;
  cajero: string;
  abiertoEn: string;
  fondo: number;
  /** Ventas del turno menos lo cancelado durante el turno, en centavos */
  ventas: Record<Metodo, number>;
  /** Efectivo que debe haber en el cajón */
  esperado: number;
};

export type CorteCerrado = Corte & { contado: number };

export type Venta = {
  id: string;
  total: number;
  metodoPago: Metodo;
  cancelada: boolean;
  creadaEn: string;
  usuarioId: number;
  cajero: string;
  articulos: { nombre: string; presentacion: string; cantidad: number; importe: number }[];
};
