import type { Producto } from '../../compartido/producto';

export type RenglonTicket = {
  codigo: string;
  nombre: string;
  presentacion: string;
  precioVenta: number;
  cantidad: number;
};

export type TicketAbierto = { id: string; renglones: RenglonTicket[] };

export const ticketVacio = (): TicketAbierto => ({ id: crypto.randomUUID(), renglones: [] });

/** Suma uno si el código ya está en el ticket; si no, lo agrega al final. */
export function agregar(t: TicketAbierto, producto: Producto, presentacionId: number): TicketAbierto {
  const p = producto.presentaciones.find((x) => x.id === presentacionId)!;
  const esta = t.renglones.some((r) => r.codigo === p.codigo);
  return {
    ...t,
    renglones: esta
      ? t.renglones.map((r) => (r.codigo === p.codigo ? { ...r, cantidad: r.cantidad + 1 } : r))
      : [
          ...t.renglones,
          { codigo: p.codigo, nombre: producto.nombre, presentacion: p.nombre, precioVenta: p.precioVenta, cantidad: 1 },
        ],
  };
}
