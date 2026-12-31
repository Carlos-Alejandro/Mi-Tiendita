import { z } from 'zod';

/** Milímetros de papel de las impresoras de tickets comunes */
export const ANCHOS = [58, 80] as const;

export const ConfigTicket = z.object({
  tienda: z.string().trim().min(1, 'Escribe el nombre de la tienda').max(80, 'El nombre es demasiado largo'),
  /** Vacía si todavía no hay: el nombre de la tienda se usa aunque no se imprima */
  impresora: z.string(),
  ancho: z.literal(ANCHOS, 'Elige el ancho del papel'),
});
export type ConfigTicket = z.infer<typeof ConfigTicket>;

export const PedidoTicket = z.object({
  ventaId: z.string(),
  /** Centavos que entregó el cliente; solo se conocen justo después de cobrar */
  recibido: z.number().int().nonnegative().optional(),
});
export type PedidoTicket = z.infer<typeof PedidoTicket>;
