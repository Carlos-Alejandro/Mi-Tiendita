import { COLCHON, PERIODO, type Reporte, type ReporteProducto } from '../compartido/reportes.ts';
import type { Base } from './base.ts';

const CONSULTA = `
with v as (
  select vi.producto_id,
         sum(vi.cantidad * vi.factor)                     as piezas,
         sum(vi.importe)                                  as ingreso,
         sum(vi.cantidad * vi.factor * vi.costo_unitario) as costo
  from venta_items vi
  join ventas ve on ve.id = vi.venta_id
  where ve.estado = 'cobrada'
    and ve.creada_en >= datetime('now', '-' || :periodo || ' days')
  group by vi.producto_id
), base as (
  select p.id, p.nombre, p.activo, p.stock, p.costo_promedio as costo,
         pv.nombre as proveedor, pv.telefono,
         coalesce(v.piezas, 0)            as piezas,
         coalesce(v.ingreso, 0)           as ingreso,
         coalesce(v.ingreso - v.costo, 0) as ganancia,
         -- un producto nuevo se divide entre sus días reales, no entre todo el periodo
         coalesce(v.piezas, 0) / max(1.0, min(cast(:periodo as real),
           julianday('now') - julianday(p.creado_en))) as diaria,
         coalesce(pv.dias_entrega, 1)       as entrega,
         coalesce(pv.dias_entre_pedidos, 7) as entre_pedidos
  from productos p
  left join v on v.producto_id = p.id
  left join proveedores pv on pv.id = p.proveedor_id
  -- lo que se vendió y luego se desactivó sigue contando en la ganancia
  where p.activo = 1 or v.piezas > 0
)
select id, nombre, activo, proveedor, telefono, stock, costo, piezas, ingreso,
       round(ganancia)                                    as ganancia,
       round(100.0 * ganancia / nullif(ingreso, 0), 1)    as margen,
       round(max(stock, 0) / nullif(diaria, 0), 1)        as diasParaAgotarse,
       activo and diaria > 0 and stock <= diaria * (entrega + :colchon) as comprarYa,
       max(0, cast(diaria * (entrega + entre_pedidos + :colchon) - stock + 0.999 as integer)) as sugerido
from base
order by nombre collate nocase`;

type Fila = Omit<ReporteProducto, 'activo' | 'comprarYa'> & { activo: number; comprarYa: number };

export function productos(db: Base): Reporte {
  const filas = db.prepare(CONSULTA).all({ periodo: PERIODO, colchon: COLCHON }) as Fila[];
  const dias = db
    .prepare("select julianday('now') - julianday(min(creada_en)) from ventas where estado = 'cobrada'")
    .pluck()
    .get() as number | null;
  return {
    diasConVentas: dias,
    productos: filas.map((f) => ({ ...f, activo: f.activo === 1, comprarYa: f.comprarYa === 1 })),
  };
}
