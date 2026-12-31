import { DatosAjuste, type Movimiento } from '../compartido/compras.ts';
import { noSeParte, stockEntero } from '../compartido/producto.ts';
import type { Base } from './base.ts';
import { obtener } from './productos.ts';
import { moverStock } from './stock.ts';

/** Devuelve el stock que queda. */
export function ajustar(db: Base, entrada: unknown): number {
  const { productoId, motivo, ajuste } = DatosAjuste.parse(entrada);

  return db.transaction(() => {
    const producto = obtener(db, productoId);
    if (!producto) throw new Error('El producto ya no existe');
    const { stock, nombre, presentaciones } = producto;
    const cantidad = ajuste.tipo === 'merma' ? ajuste.perdido : ajuste.contado;
    if (stockEntero(presentaciones) && !Number.isInteger(cantidad)) throw new Error(noSeParte(nombre));
    if (ajuste.tipo === 'merma') {
      moverStock(db, productoId, 'merma', -ajuste.perdido, motivo || null);
    } else if (ajuste.contado !== stock) {
      moverStock(db, productoId, 'ajuste', ajuste.contado - stock, motivo || 'conteo');
    }
    return db.prepare('select stock from productos where id = ?').pluck().get(productoId) as number;
  })();
}

export function movimientos(db: Base, productoId: number): Movimiento[] {
  return db
    .prepare(
      `select id, tipo, cantidad, creado_en as creadoEn,
              case when tipo in ('merma', 'ajuste') then referencia end as motivo
       from movimientos where producto_id = ? order by id desc limit 50`,
    )
    .all(productoId) as Movimiento[];
}
