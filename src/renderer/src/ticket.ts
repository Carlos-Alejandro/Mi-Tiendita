import { unidadDe, type Producto } from '../../compartido/producto';

export type RenglonTicket = {
  codigo: string;
  nombre: string;
  presentacion: string;
  precioVenta: number;
  /** 0 mientras falta escribir el peso */
  cantidad: number;
  /** Se está escribiendo en gramos */
  enGramos?: boolean;
};

export type TicketAbierto = { id: string; renglones: RenglonTicket[] };

export const ticketVacio = (): TicketAbierto => ({ id: crypto.randomUUID(), renglones: [] });

const CLAVE = 'peso-en-gramos';
/** Cada tienda pesa siempre igual: la última unidad elegida sirve para el siguiente producto */
export const recordarUnidad = (enGramos: boolean) => localStorage.setItem(CLAVE, enGramos ? '1' : '');

/** Lo que se cuenta suma uno cada vez; lo que se pesa entra sin cantidad, para no cobrar un kilo que nadie pesó. */
export function agregar(t: TicketAbierto, producto: Producto, presentacionId: number): TicketAbierto {
  const p = producto.presentaciones.find((x) => x.id === presentacionId)!;
  const uno = unidadDe(p.nombre) === 'pieza' ? 1 : 0;
  const esta = t.renglones.some((r) => r.codigo === p.codigo);
  return {
    ...t,
    renglones: esta
      ? t.renglones.map((r) => (r.codigo === p.codigo ? { ...r, cantidad: r.cantidad + uno } : r))
      : [
          ...t.renglones,
          { codigo: p.codigo, nombre: producto.nombre, presentacion: p.nombre, precioVenta: p.precioVenta, cantidad: uno, enGramos: Boolean(localStorage.getItem(CLAVE)) },
        ],
  };
}
