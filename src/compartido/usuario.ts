import { z } from 'zod';

export const ROLES = ['dueno', 'cajero'] as const;
export type Rol = (typeof ROLES)[number];

export const Pin = z.string('Escribe el PIN').regex(/^\d{4}$/, 'El PIN lleva 4 dígitos');

export const DatosUsuario = z.object({
  id: z.number().int().optional(),
  nombre: z.string().trim().min(1, 'Escribe el nombre').max(60, 'El nombre es demasiado largo'),
  rol: z.enum(ROLES),
  activo: z.boolean(),
  /** Vacío al editar: conserva el PIN que ya tenía */
  pin: Pin.optional(),
});
export type DatosUsuario = z.infer<typeof DatosUsuario>;

export const DatosDueno = z.object({
  /** Alguien que ya cobraba antes de que existiera el PIN */
  usuarioId: z.number().int().optional(),
  nombre: z.string().optional(),
  pin: Pin,
});
export type DatosDueno = z.infer<typeof DatosDueno>;

/** Quien está usando la app */
export type Sesion = { id: number; nombre: string; rol: Rol };

export type Usuario = Sesion & { activo: boolean; tienePin: boolean };

export type EstadoAcceso = {
  sesion: Sesion | null;
  /** false hasta que exista un dueño con PIN */
  configurado: boolean;
  usuarios: { id: number; nombre: string }[];
  /** El nombre configurado para el ticket */
  tienda: string | null;
  /** Quién tiene la caja abierta, para saberlo antes de entrar */
  turno: { cajero: string; abiertoEn: string } | null;
};
