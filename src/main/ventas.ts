import { importe, Ticket, type Venta } from '../compartido/caja.ts';
import { noSeParte, unidadDe } from '../compartido/producto.ts';
import { MAXIMO_KILOS, pesaDemasiado } from '../compartido/peso.ts';
import type { Base } from './base.ts';
import { turnoDe } from './caja.ts';
import { moverStock } from './stock.ts';

type Precio = {
  presentacionId: number;
  productoId: number;
  factor: number;
  precioVenta: number;
  costo: number;
  nombre: string;
  presentacion: string;
};

export function cobrar(db: Base, entrada: unknown): { repetida: boolean; total: number } {
  const t = Ticket.parse(entrada);

  return db.transaction(() => {
    const previa = db.prepare('select total from ventas where id = ?').get(t.id) as { total: number } | undefined;
    if (previa) return { repetida: true, total: previa.total };

    const turno = turnoDe(db);
    const buscar = db.prepare(
      `select pr.id as presentacionId, pr.producto_id as productoId, pr.factor,
              pr.precio_venta as precioVenta, p.costo_promedio as costo,
              p.nombre, pr.nombre as presentacion
       from presentaciones pr join productos p on p.id = pr.producto_id
       where pr.codigo = ? and p.activo = 1`,
    );
    const items = t.renglones.map((r) => {
      const p = buscar.get(r.codigo) as Precio | undefined;
      if (!p) throw new Error(`El código ${r.codigo} no está registrado o está desactivado`);
      if (unidadDe(p.presentacion) === 'pieza' && !Number.isInteger(r.cantidad)) throw new Error(noSeParte(p.nombre));
      if (unidadDe(p.presentacion) === 'kilo' && r.cantidad > MAXIMO_KILOS) throw new Error(pesaDemasiado(p.nombre));
      return { ...p, cantidad: r.cantidad, importe: importe(p.precioVenta, r.cantidad) };
    });
    const total = items.reduce((s, i) => s + i.importe, 0);
    if (total !== t.totalVisto) throw new Error('Cambió un precio; revisa el ticket antes de cobrar');

    db.prepare('insert into ventas (id, usuario_id, corte_id, total, metodo_pago) values (?, ?, ?, ?, ?)').run(
      t.id,
      turno.usuarioId,
      turno.id,
      total,
      t.metodoPago,
    );
    const guardarItem = db.prepare(
      `insert into venta_items (venta_id, producto_id, presentacion_id, cantidad, factor, importe, costo_unitario)
       values (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const i of items) {
      guardarItem.run(t.id, i.productoId, i.presentacionId, i.cantidad, i.factor, i.importe, i.costo);
      // El stock puede quedar negativo: el producto está en el mostrador, lo que falla es el conteo
      moverStock(db, i.productoId, 'venta', -i.cantidad * i.factor, t.id);
    }
    return { repetida: false, total };
  })();
}

export function cancelar(db: Base, id: string) {
  db.transaction(() => {
    if (obtener(db, id).cancelada) throw new Error('Esta venta ya estaba cancelada');
    const turno = turnoDe(db);
    db.prepare(
      "update ventas set estado = 'cancelada', cancelada_en = datetime('now'), cancelada_corte_id = ? where id = ?",
    ).run(turno.id, id);
    const items = db
      .prepare('select producto_id as productoId, cantidad * factor as piezas from venta_items where venta_id = ?')
      .all(id) as { productoId: number; piezas: number }[];
    for (const i of items) moverStock(db, i.productoId, 'cancelacion', i.piezas, id);
  })();
}

type Fila = Omit<Venta, 'cancelada' | 'articulos'> & { estado: string };

const CONSULTA = `
  select v.id, v.total, v.metodo_pago as metodoPago, v.estado, v.creada_en as creadaEn,
         v.usuario_id as usuarioId, u.nombre as cajero
  from ventas v join usuarios u on u.id = v.usuario_id`;

function completar(db: Base, { estado, ...fila }: Fila): Venta {
  const articulos = db
    .prepare(
      `select p.nombre, pr.nombre as presentacion, vi.cantidad, vi.importe
       from venta_items vi
       join productos p on p.id = vi.producto_id
       join presentaciones pr on pr.id = vi.presentacion_id
       where vi.venta_id = ? order by vi.id`,
    )
    .all(fila.id) as Venta['articulos'];
  return { ...fila, cancelada: estado === 'cancelada', articulos };
}

export function obtener(db: Base, id: string): Venta {
  const fila = db.prepare(`${CONSULTA} where v.id = ?`).get(id) as Fila | undefined;
  if (!fila) throw new Error('No se encontró la venta');
  return completar(db, fila);
}

/** Con `usuarioId`, solo las que cobró esa persona. */
export function recientes(db: Base, usuarioId?: number): Venta[] {
  const filas = db
    .prepare(
      `${CONSULTA} where :usuario is null or v.usuario_id = :usuario
       order by v.creada_en desc, v.rowid desc limit 100`,
    )
    .all({ usuario: usuarioId ?? null }) as Fila[];
  return filas.map((f) => completar(db, f));
}
