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
  // Sumar decimales deja restos como -0.0000000000000001, que se verían como stock negativo
  db.prepare('update productos set stock = round(stock + ?, 6) where id = ?').run(piezas, productoId);
  db.prepare('insert into movimientos (producto_id, tipo, cantidad, referencia) values (?, ?, ?, ?)').run(
    productoId,
    tipo,
    piezas,
    referencia,
  );
}
