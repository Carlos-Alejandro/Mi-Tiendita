import { DatosCompra, DatosProveedor, type Compra, type Proveedor } from '../compartido/compras.ts';
import { noSeParte, unidadDe } from '../compartido/producto.ts';
import type { Base } from './base.ts';
import { moverStock } from './stock.ts';

export function listarProveedores(db: Base): Proveedor[] {
  return db
    .prepare(
      `select id, nombre, telefono, dias_entrega as diasEntrega, dias_entre_pedidos as diasEntrePedidos
       from proveedores order by nombre collate nocase`,
    )
    .all() as Proveedor[];
}

export function guardarProveedor(db: Base, entrada: unknown): Proveedor {
  const d = DatosProveedor.parse(entrada);
  const igual = listarProveedores(db).find((p) => p.nombre.toLowerCase() === d.nombre.toLowerCase());
  if (igual && igual.id !== d.id) throw new Error(`Ya existe el proveedor "${igual.nombre}"`);

  const valores = [d.nombre, d.telefono, d.diasEntrega, d.diasEntrePedidos];
  let id = d.id;
  if (id === undefined) {
    const r = db
      .prepare('insert into proveedores (nombre, telefono, dias_entrega, dias_entre_pedidos) values (?, ?, ?, ?)')
      .run(...valores);
    id = Number(r.lastInsertRowid);
  } else {
    const r = db
      .prepare('update proveedores set nombre = ?, telefono = ?, dias_entrega = ?, dias_entre_pedidos = ? where id = ?')
      .run(...valores, id);
    if (r.changes !== 1) throw new Error('El proveedor ya no existe');
  }
  return listarProveedores(db).find((p) => p.id === id)!;
}

/** Promedia lo que había con lo que llega. Sin existencias no hay nada que promediar: vale el costo nuevo. */
export function costoPromedio(stock: number, costoActual: number, piezas: number, costoNuevo: number): number {
  return stock <= 0 ? costoNuevo : (stock * costoActual + piezas * costoNuevo) / (stock + piezas);
}

export function registrar(db: Base, entrada: unknown): { id: number } {
  const d = DatosCompra.parse(entrada);

  return db.transaction(() => {
    const { lastInsertRowid } = db.prepare('insert into compras (proveedor_id) values (?)').run(d.proveedorId);
    const id = Number(lastInsertRowid);
    const buscar = db.prepare(
      `select p.id, p.stock, p.costo_promedio as costo, pr.factor,
              p.nombre, pr.nombre as presentacion
       from presentaciones pr join productos p on p.id = pr.producto_id where pr.codigo = ?`,
    );
    for (const r of d.renglones) {
      // Se lee en cada renglón: la pieza y la caja del mismo producto pueden venir en la misma compra
      const p = buscar.get(r.codigo) as
        | { id: number; stock: number; costo: number; factor: number; nombre: string; presentacion: string }
        | undefined;
      if (!p) throw new Error(`El código ${r.codigo} no está registrado`);
      if (unidadDe(p.presentacion) === 'pieza' && !Number.isInteger(r.cantidad)) throw new Error(noSeParte(p.nombre));
      const piezas = r.cantidad * p.factor;
      const costo = r.costo / p.factor;
      db.prepare('insert into compra_items (compra_id, producto_id, cantidad, costo_unitario) values (?, ?, ?, ?)').run(
        id,
        p.id,
        piezas,
        costo,
      );
      // La lista de compra usa los días de entrega del proveedor; se respeta el que ya se haya elegido
      db.prepare('update productos set costo_promedio = ?, proveedor_id = coalesce(proveedor_id, ?) where id = ?').run(
        costoPromedio(p.stock, p.costo, piezas, costo),
        d.proveedorId,
        p.id,
      );
      moverStock(db, p.id, 'compra', piezas, String(id));
    }
    return { id };
  })();
}

export function recientes(db: Base): Compra[] {
  const compras = db
    .prepare(
      `select c.id, pv.nombre as proveedor, c.creada_en as creadaEn
       from compras c left join proveedores pv on pv.id = c.proveedor_id order by c.id desc limit 30`,
    )
    .all() as Omit<Compra, 'total' | 'articulos'>[];
  const items = db.prepare(
    `select p.nombre, ci.cantidad, ci.costo_unitario as costo
     from compra_items ci join productos p on p.id = ci.producto_id where ci.compra_id = ? order by ci.id`,
  );
  return compras.map((c) => {
    const articulos = items.all(c.id) as Compra['articulos'];
    return { ...c, articulos, total: Math.round(articulos.reduce((s, a) => s + a.cantidad * a.costo, 0)) };
  });
}
