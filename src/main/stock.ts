import type { Movimiento } from '../compartido/compras.ts';
import type { Base } from './base.ts';

/** Único lugar que cambia el stock de un producto existente: siempre deja su movimiento. Llamar dentro de una transacción. */
export function moverStock(
  db: Base,
  productoId: number,
  tipo: Movimiento['tipo'],
  piezas: number,
  referencia: string | null,
) {
  db.prepare('update productos set stock = stock + ? where id = ?').run(piezas, productoId);
  db.prepare('insert into movimientos (producto_id, tipo, cantidad, referencia) values (?, ?, ?, ?)').run(
    productoId,
    tipo,
    piezas,
    referencia,
  );
}
