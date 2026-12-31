import { unidadDe, type Producto } from '../../compartido/producto';
import { aTextoPesos } from '../../compartido/dinero';

export type RenglonCompra = {
  codigo: string;
  nombre: string;
  presentacion: string;
  precioVenta: number;
  cantidad: string;
  costo: string;
};

export type CompraAbierta = { proveedorId: number | null; renglones: RenglonCompra[] };

export const compraVacia = (): CompraAbierta => ({ proveedorId: null, renglones: [] });

/** Suma uno si el código ya está y se cuenta por pieza; si no, lo agrega con el costo que tiene hoy, para corregirlo si cambió. */
export function agregarACompra(c: CompraAbierta, producto: Producto, presentacionId: number): CompraAbierta {
  const p = producto.presentaciones.find((x) => x.id === presentacionId)!;
  if (c.renglones.some((r) => r.codigo === p.codigo)) {
    if (unidadDe(p.nombre) !== 'pieza') return c;
    return {
      ...c,
      renglones: c.renglones.map((r) =>
        r.codigo === p.codigo ? { ...r, cantidad: String((Number(r.cantidad) || 0) + 1) } : r,
      ),
    };
  }
  const nuevo: RenglonCompra = {
    codigo: p.codigo,
    nombre: producto.nombre,
    presentacion: p.nombre,
    precioVenta: p.precioVenta,
    cantidad: '1',
    costo: producto.costo > 0 ? aTextoPesos(producto.costo * p.factor, 4) : '',
  };
  return { ...c, renglones: [...c.renglones, nuevo] };
}
