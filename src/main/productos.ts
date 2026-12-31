import type { Base } from './base.ts';
import { normalizar } from '../compartido/codigo.ts';
import { sinAcentos } from '../compartido/texto.ts';
import { DatosProducto, noSeParte, stockEntero, type Presentacion, type Producto } from '../compartido/producto.ts';

type Fila = Omit<Producto, 'activo' | 'presentaciones'> & { activo: number };

const COLUMNAS = 'id, nombre, marca, categoria, proveedor_id as proveedorId, stock, costo_promedio as costo, activo';
const COLUMNAS_PRESENTACION = 'id, codigo, nombre, factor, precio_venta as precioVenta';

export function listar(db: Base): Producto[] {
  const filas = db.prepare(`select ${COLUMNAS} from productos order by nombre collate nocase`).all() as Fila[];
  const porProducto = new Map<number, Presentacion[]>();
  const todas = db
    .prepare(`select producto_id as productoId, ${COLUMNAS_PRESENTACION} from presentaciones order by factor, id`)
    .all() as (Presentacion & { productoId: number })[];
  for (const { productoId, ...p } of todas) {
    porProducto.set(productoId, [...(porProducto.get(productoId) ?? []), p]);
  }
  return filas.map((f) => ({ ...f, activo: f.activo === 1, presentaciones: porProducto.get(f.id) ?? [] }));
}

export function obtener(db: Base, id: number): Producto | null {
  const fila = db.prepare(`select ${COLUMNAS} from productos where id = ?`).get(id) as Fila | undefined;
  if (!fila) return null;
  const presentaciones = db
    .prepare(`select ${COLUMNAS_PRESENTACION} from presentaciones where producto_id = ? order by factor, id`)
    .all(id) as Presentacion[];
  return { ...fila, activo: fila.activo === 1, presentaciones };
}

/** Incluye productos inactivos: quien llama decide, porque su código sigue ocupado. */
export function buscar(db: Base, codigo: string): { producto: Producto; presentacionId: number } | null {
  const pr = db
    .prepare('select id, producto_id as productoId from presentaciones where codigo = ?')
    .get(normalizar(codigo)) as { id: number; productoId: number } | undefined;
  if (!pr) return null;
  return { producto: obtener(db, pr.productoId)!, presentacionId: pr.id };
}

/** Hasta 8 productos activos cuyo nombre o marca contiene todas las palabras; primero los que empiezan igual. */
export function porNombre(db: Base, texto: string): Producto[] {
  const buscado = sinAcentos(texto.trim());
  if (!buscado) return [];
  const palabras = buscado.split(/\s+/);
  const filas = db
    .prepare('select id, nombre, marca from productos where activo = 1 order by nombre collate nocase')
    .all() as { id: number; nombre: string; marca: string | null }[];
  return filas
    .map((f) => ({ id: f.id, nombre: sinAcentos(f.nombre), todo: sinAcentos(`${f.nombre} ${f.marca ?? ''}`) }))
    .filter((f) => palabras.every((p) => f.todo.includes(p)))
    .sort((a, b) => Number(b.nombre.startsWith(buscado)) - Number(a.nombre.startsWith(buscado)))
    .slice(0, 8)
    .map((f) => obtener(db, f.id)!);
}

export function guardar(db: Base, entrada: unknown): Producto {
  const datos = DatosProducto.parse(entrada);

  if (stockEntero(datos.presentaciones) && !Number.isInteger(datos.stockInicial)) throw new Error(noSeParte(datos.nombre));

  return db.transaction(() => {
    const vistos = new Set<string>();
    for (const p of datos.presentaciones) {
      if (vistos.has(p.codigo)) throw new Error(`El código ${p.codigo} está repetido en este producto`);
      vistos.add(p.codigo);
      const dueno = db
        .prepare(
          `select pr.id, p.nombre from presentaciones pr
           join productos p on p.id = pr.producto_id where pr.codigo = ?`,
        )
        .get(p.codigo) as { id: number; nombre: string } | undefined;
      if (dueno && dueno.id !== p.id) {
        throw new Error(`El código ${p.codigo} ya está registrado en "${dueno.nombre}"`);
      }
    }

    const id = datos.id === undefined ? crear(db, datos) : actualizar(db, datos.id, datos);

    for (const p of datos.presentaciones) {
      if (p.id === undefined) {
        db.prepare(
          'insert into presentaciones (producto_id, codigo, nombre, factor, precio_venta) values (?, ?, ?, ?, ?)',
        ).run(id, p.codigo, p.nombre, p.factor, p.precioVenta);
      } else {
        const r = db
          .prepare(
            'update presentaciones set codigo = ?, nombre = ?, factor = ?, precio_venta = ? where id = ? and producto_id = ?',
          )
          .run(p.codigo, p.nombre, p.factor, p.precioVenta, p.id, id);
        if (r.changes !== 1) throw new Error('La presentación no pertenece a este producto');
      }
    }
    return obtener(db, id)!;
  })();
}

type Datos = ReturnType<typeof DatosProducto.parse>;

function crear(db: Base, d: Datos): number {
  const { lastInsertRowid } = db
    .prepare(
      'insert into productos (nombre, marca, categoria, proveedor_id, costo_promedio, stock, activo) values (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(d.nombre, d.marca, d.categoria, d.proveedorId, d.costo, d.stockInicial, d.activo ? 1 : 0);
  const id = Number(lastInsertRowid);
  if (d.stockInicial > 0) {
    db.prepare(
      "insert into movimientos (producto_id, tipo, cantidad, referencia) values (?, 'ajuste', ?, 'stock inicial')",
    ).run(id, d.stockInicial);
  }
  return id;
}

function actualizar(db: Base, id: number, d: Datos): number {
  const r = db
    .prepare(
      'update productos set nombre = ?, marca = ?, categoria = ?, proveedor_id = ?, costo_promedio = ?, activo = ? where id = ?',
    )
    .run(d.nombre, d.marca, d.categoria, d.proveedorId, d.costo, d.activo ? 1 : 0, id);
  if (r.changes !== 1) throw new Error('El producto ya no existe');
  return id;
}

/** Última cifra de un EAN-13, calculada con las 12 anteriores */
export function digitoVerificador(doce: string): string {
  const suma = [...doce].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return String((10 - (suma % 10)) % 10);
}

/** Códigos EAN-13 libres que empiezan con 2 (uso interno) para lo que no trae código, como pan o granel. */
export function* codigosInternos(db: Base, ocupado: (codigo: string) => boolean): Generator<string, never> {
  const existe = db.prepare('select 1 from presentaciones where codigo = ?');
  for (let n = 1; ; n++) {
    const base = '2' + String(n).padStart(11, '0');
    const codigo = base + digitoVerificador(base);
    if (!ocupado(codigo) && !existe.get(codigo)) yield codigo;
  }
}

export const codigoInterno = (db: Base, usados: string[] = []): string =>
  codigosInternos(db, (c) => usados.includes(c)).next().value;
