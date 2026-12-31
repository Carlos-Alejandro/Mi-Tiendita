import { z } from 'zod';
import { aCentavos } from '../compartido/dinero.ts';
import type { RenglonConProblema, Revision } from '../compartido/importacion.ts';
import { DatosProducto, noSeParte, stockEntero } from '../compartido/producto.ts';
import { sinAcentos } from '../compartido/texto.ts';
import type { Base } from './base.ts';
import type { Celda, leerExcel } from './excel.ts';
import { codigosInternos, digitoVerificador, guardar } from './productos.ts';

type Fila = ReturnType<typeof leerExcel>[number];
type Campo = 'codigo' | 'nombre' | 'unidad' | 'costo' | 'precio' | 'stock' | 'marca' | 'categoria';

// Además de los títulos de la plantilla, los que suelen traer las listas de proveedores y otros sistemas
const COLUMNAS: Record<Campo, RegExp> = {
  codigo: /^(codigo( de barras?)?|barras|cod\.?|ean|upc)$/,
  nombre: /^(nombre|producto|descripcion|articulo)( del producto)?$/,
  unidad: /^(se vende por|unidad( de medida)?|presentacion)$/,
  costo: /^(costo|precio de compra|precio costo)( con iva)?( \(\$\))?$/,
  precio: /^(precio|precio (de )?venta|venta|precio publico)( con iva)?( \(\$\))?$/,
  stock: /^(stock|existencias?|cantidad|inventario)$/,
  marca: /^marca$/,
  categoria: /^(categoria|departamento)$/,
};
const OBLIGATORIAS = { nombre: 'Nombre', costo: 'Costo con IVA', precio: 'Precio con IVA' } as const;

const limpio = (c: Celda | undefined) => String(c ?? '').trim();
const clave = (t: string) => sinAcentos(t.trim()).replace(/\s+/g, ' ');

function ubicarColumnas(titulos: Celda[]) {
  const lugar = {} as Record<Campo, number>;
  for (const [campo, patron] of Object.entries(COLUMNAS)) {
    lugar[campo as Campo] = titulos.findIndex((t) => patron.test(clave(limpio(t))));
  }
  const faltan = Object.entries(OBLIGATORIAS).filter(([c]) => lugar[c as Campo] < 0).map(([, titulo]) => titulo);
  if (faltan.length) {
    throw new Error(`En la primera fila del archivo falta el título: ${faltan.join(', ')}. Usa la plantilla como guía.`);
  }
  return lugar;
}

function leerCodigo(celda: Celda | undefined): { codigo: string | null; ceros: boolean } {
  const codigo = limpio(celda);
  if (!codigo) return { codigo: null, ceros: false };
  // Si el archivo pasó por CSV, Excel guarda 7.50106E+12 y las demás cifras ya no existen
  if (/^\d([.,]\d+)?e\+?\d+$/i.test(codigo) || /^\d{5,7}0{6,}$/.test(codigo)) {
    throw new Error(`El código está incompleto (${codigo}): Excel lo recortó. Escríbelo otra vez`);
  }
  if (typeof celda === 'number' && /^\d{9,11}$/.test(codigo)) {
    const completo = codigo.padStart(13, '0');
    if (digitoVerificador(completo.slice(0, 12)) === completo[12]) return { codigo: completo, ceros: true };
  }
  return { codigo, ceros: false };
}

function leerPesos(celda: Celda | undefined, que: string, decimales: 2 | 4): number {
  if (limpio(celda) === '') throw new Error(`Falta el ${que}`);
  if (typeof celda === 'number') return Number((celda * 100).toFixed(decimales - 2));
  // Solo se quitan las comas de miles: "19,50" no debe volverse 1950
  const t = limpio(celda).replace(/^\$\s*/, '');
  const centavos = aCentavos(/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t) ? t.replaceAll(',', '') : t, decimales);
  if (centavos === null) throw new Error(`El ${que} no es un número: ${limpio(celda)}`);
  return centavos;
}

function leerStock(celda: Celda | undefined): number {
  const t = limpio(celda);
  const n = t === '' ? 0 : Number(/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t) ? t.replaceAll(',', '') : t);
  if (Number.isNaN(n)) throw new Error(`El stock no es un número: ${t}`);
  return n;
}

function leerUnidad(celda: Celda | undefined) {
  const t = clave(limpio(celda));
  if (/^(|piezas?|pzas?\.?|pz\.?|unidad)$/.test(t)) return 'Pieza';
  if (/^(kilos?|kilogramos?|kgs?\.?)$/.test(t)) return 'Kilo';
  if (/^(gramos?|grs?\.?|g)$/.test(t)) throw new Error('Pon Kilo, con costo y precio por kilo; en la caja se pueden escribir gramos');
  throw new Error(`"Se vende por" debe decir Pieza o Kilo, no "${limpio(celda)}"`);
}

function analizar(db: Base, filas: Fila[]) {
  const conDatos = filas.filter((f) => f.celdas.some((c) => limpio(c) !== ''));
  const [titulos, ...renglones] = conDatos;
  if (!titulos || !renglones.length) throw new Error('El archivo no tiene productos en su primera hoja');
  const lugar = ubicarColumnas(titulos.celdas);

  const codigos = new Set(db.prepare('select codigo from presentaciones').pluck().all() as string[]);
  const nombres = new Set((db.prepare('select nombre from productos').pluck().all() as string[]).map(clave));
  /** En qué fila apareció ya cada código, o cada nombre sin código */
  const vistos = new Map<string, number>();

  const nuevos: { datos: z.output<typeof DatosProducto>; sinCodigo: boolean }[] = [];
  const errores: RenglonConProblema[] = [];
  const avisos: RenglonConProblema[] = [];
  let yaRegistrados = 0;
  let sinStock = 0;
  let cerosRecuperados = 0;

  for (const { numero: fila, celdas } of renglones) {
    const celda = (c: Campo) => (lugar[c] < 0 ? null : celdas[lugar[c]]);
    const nombre = limpio(celda('nombre'));
    try {
      const { codigo, ceros } = leerCodigo(celda('codigo'));
      const unidad = leerUnidad(celda('unidad'));
      const datos = DatosProducto.parse({
        nombre,
        marca: limpio(celda('marca')),
        categoria: limpio(celda('categoria')),
        costo: leerPesos(celda('costo'), 'costo', 4),
        stockInicial: leerStock(celda('stock')),
        presentaciones: [
          { codigo: codigo ?? 'pendiente', nombre: unidad, factor: 1, precioVenta: leerPesos(celda('precio'), 'precio', 2) },
        ],
      });
      if (stockEntero(datos.presentaciones) && !Number.isInteger(datos.stockInicial)) throw new Error(noSeParte(nombre));
      const definitivo = datos.presentaciones[0]!.codigo;
      const marca = codigo ? `codigo ${definitivo}` : `nombre ${clave(nombre)}`;
      const antes = vistos.get(marca);
      if (antes) throw new Error(`${codigo ? 'El código' : 'El nombre, sin código,'} se repite en la fila ${antes}`);
      vistos.set(marca, fila);
      if (codigo ? codigos.has(definitivo) : nombres.has(clave(nombre))) {
        yaRegistrados++;
        continue;
      }
      nuevos.push({ datos, sinCodigo: !codigo });
      if (ceros) cerosRecuperados++;
      if (limpio(celda('stock')) === '') sinStock++;
      const { precioVenta } = datos.presentaciones[0]!;
      if (datos.costo === 0) avisos.push({ fila, nombre, mensaje: 'El costo es 0: su ganancia saldrá inflada' });
      else if (precioVenta < datos.costo) avisos.push({ fila, nombre, mensaje: 'El precio es menor que el costo' });
    } catch (e) {
      const mensaje = e instanceof z.ZodError ? (e.issues[0]?.message ?? 'Datos inválidos') : (e as Error).message;
      errores.push({ fila, nombre, mensaje });
    }
  }
  return { nuevos, errores, avisos, yaRegistrados, sinStock, cerosRecuperados, vistos };
}

export function revisar(db: Base, filas: Fila[]): Omit<Revision, 'archivo'> {
  const { nuevos, errores, avisos, yaRegistrados, sinStock, cerosRecuperados } = analizar(db, filas);
  return {
    nuevos: nuevos.length,
    errores,
    avisos,
    yaRegistrados,
    sinStock,
    cerosRecuperados,
    muestra: nuevos.slice(0, 5).map(({ datos: d, sinCodigo }) => ({
      codigo: sinCodigo ? null : d.presentaciones[0]!.codigo,
      nombre: d.nombre,
      unidad: d.presentaciones[0]!.nombre,
      costo: d.costo,
      precioVenta: d.presentaciones[0]!.precioVenta,
      stock: d.stockInicial,
    })),
  };
}

/** Guarda todos los productos nuevos o ninguno; los renglones con error se omiten. */
export function importar(db: Base, filas: Fila[]): number {
  return db.transaction(() => {
    const { nuevos, vistos } = analizar(db, filas);
    // Un código interno no debe ocupar uno que venga más abajo en el archivo
    const internos = codigosInternos(db, (c) => vistos.has(`codigo ${c}`));
    for (const { datos, sinCodigo } of nuevos) {
      if (sinCodigo) datos.presentaciones[0]!.codigo = internos.next().value;
      guardar(db, datos);
    }
    return nuevos.length;
  })();
}
