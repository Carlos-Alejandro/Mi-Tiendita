import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { aCentavos, aTextoPesos } from '../compartido/dinero.ts';
import type { DatosProducto } from '../compartido/producto.ts';
import { abrirBase, type Base } from './base.ts';
import { sugerir } from './sugerencias.ts';
import { buscar, codigoInterno, guardar, listar } from './productos.ts';
import { faltaRespaldoDeHoy, prepararRestauracion, reemplazar, respaldar, ultimoRespaldo } from './respaldo.ts';

const raiz = mkdtempSync(join(tmpdir(), 'tiendita-test-'));
const abiertas: Base[] = [];
let carpeta: string;
let ruta: string;
let db: Base;

const abrir = (r: string) => {
  const b = abrirBase(r);
  abiertas.push(b);
  return b;
};

beforeEach(() => {
  carpeta = mkdtempSync(join(raiz, 'caso-'));
  ruta = join(carpeta, 'tiendita.db');
  db = abrir(ruta);
});

after(() => {
  for (const b of abiertas) if (b.open) b.close();
  rmSync(raiz, { recursive: true, force: true });
});

const refresco = (cambios: Partial<DatosProducto> = {}): DatosProducto => ({
  nombre: 'Refresco',
  costo: 1400,
  stockInicial: 48,
  presentaciones: [
    { codigo: '012345678905', nombre: 'Pieza', factor: 1, precioVenta: 1900 },
    { codigo: '7501000000001', nombre: 'Caja 24', factor: 24, precioVenta: 42000 },
  ],
  ...cambios,
});

test('el alta guarda stock inicial con su movimiento de ajuste', () => {
  const p = guardar(db, refresco());
  assert.equal(p.stock, 48);
  assert.deepEqual(db.prepare('select tipo, cantidad, referencia from movimientos').all(), [
    { tipo: 'ajuste', cantidad: 48, referencia: 'stock inicial' },
  ]);
});

test('UPC-A y EAN-13 con cero son el mismo código, sin duplicados', () => {
  guardar(db, refresco());
  assert.equal(buscar(db, '012345678905')?.producto.nombre, 'Refresco');
  assert.equal(buscar(db, '0012345678905')?.producto.nombre, 'Refresco');
  const otro = refresco({
    nombre: 'Otro',
    presentaciones: [{ codigo: '0012345678905', nombre: 'Pieza', factor: 1, precioVenta: 100 }],
  });
  assert.throws(() => guardar(db, otro), /ya está registrado en "Refresco"/);
  assert.equal(listar(db).length, 1);
});

test('un código repetido dentro del mismo producto no guarda nada', () => {
  const p = { codigo: '7501', nombre: 'Pieza', factor: 1, precioVenta: 100 };
  assert.throws(() => guardar(db, refresco({ presentaciones: [p, p] })), /repetido/);
  assert.equal(listar(db).length, 0);
});

test('editar cambia datos y precio, pero no el stock', () => {
  const p = guardar(db, refresco());
  const [pieza, caja] = p.presentaciones;
  const e = guardar(db, {
    ...refresco({ id: p.id, nombre: 'Refresco 600 ml', stockInicial: 999, activo: false }),
    presentaciones: [{ ...pieza!, precioVenta: 2000 }, caja!],
  });
  assert.equal(e.nombre, 'Refresco 600 ml');
  assert.equal(e.stock, 48);
  assert.equal(e.activo, false);
  assert.equal(e.presentaciones[0]!.precioVenta, 2000);
  assert.equal(db.prepare('select count(*) from movimientos').pluck().get(), 1);
  assert.equal(buscar(db, '7501000000001')?.producto.activo, false);
});

test('no se puede editar una presentación de otro producto', () => {
  const a = guardar(db, refresco());
  const b = guardar(db, refresco({ nombre: 'B', presentaciones: [{ codigo: '99', nombre: 'Pieza', factor: 1, precioVenta: 1 }] }));
  const ajena = { ...a.presentaciones[0]!, precioVenta: 1 };
  assert.throws(() => guardar(db, refresco({ id: b.id, presentaciones: [ajena] })), /no pertenece/);
  assert.equal(buscar(db, '012345678905')?.producto.presentaciones[0]!.precioVenta, 1900);
});

test('rechaza datos inválidos', () => {
  assert.throws(() => guardar(db, refresco({ nombre: '  ' })), /Falta el nombre/);
  assert.throws(() => guardar(db, refresco({ costo: -1 })), /negativo/);
  assert.throws(() => guardar(db, refresco({ presentaciones: [] })), /al menos un código/);
});

test('una venta exige saber quién cobró', () => {
  assert.throws(
    () => db.prepare("insert into ventas (id, total, metodo_pago) values ('x', 1, 'efectivo')").run(),
    /usuario_id/,
  );
});

test('el código interno es EAN-13 válido, empieza con 2 y no se repite', () => {
  const c = codigoInterno(db);
  assert.match(c, /^2\d{12}$/);
  assert.equal([...c].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0) % 10, 0);
  guardar(db, refresco({ presentaciones: [{ codigo: c, nombre: 'Pieza', factor: 1, precioVenta: 100 }] }));
  const segundo = codigoInterno(db);
  assert.notEqual(segundo, c);
  // Dos presentaciones sin guardar todavía tampoco deben recibir el mismo
  assert.notEqual(codigoInterno(db, [segundo]), segundo);
});

test('pesos a centavos sin errores de decimales', () => {
  assert.equal(aCentavos('19.99'), 1999);
  assert.equal(aCentavos('$ 19'), 1900);
  assert.equal(aCentavos('14.5833', 4), 1458.33);
  for (const malo of ['', '-1', '1.999', 'abc', '1,500', '.']) assert.equal(aCentavos(malo), null, malo);
  assert.equal(aTextoPesos(1458.33, 4), '14.5833');
  assert.equal(aTextoPesos(1400, 4), '14.00');
});

test('un respaldo se restaura y conserva copia de lo que había', async () => {
  guardar(db, refresco());
  const usb = mkdtempSync(join(carpeta, 'usb-'));
  assert.equal(faltaRespaldoDeHoy(usb), true);
  const archivo = await respaldar(db, usb);
  assert.equal(faltaRespaldoDeHoy(usb), false);
  assert.equal(faltaRespaldoDeHoy(usb, new Date(Date.now() + 864e5)), true);
  assert.ok(ultimoRespaldo(usb));
  assert.equal(readdirSync(usb).length, 1);

  guardar(db, refresco({ nombre: 'Posterior', presentaciones: [{ codigo: '55', nombre: 'Pieza', factor: 1, precioVenta: 1 }] }));
  const previas = join(carpeta, 'previas');
  const entrante = await prepararRestauracion(db, ruta, archivo, previas);
  db.close();
  reemplazar(ruta, entrante);
  db = abrir(ruta);

  assert.deepEqual(listar(db).map((p) => p.nombre), ['Refresco']);
  assert.equal(readdirSync(usb).length, 1);
  const previa = abrir(join(previas, readdirSync(previas)[0]!));
  assert.equal(listar(previa).length, 2);
});

test('un archivo que no es respaldo se rechaza sin tocar la base', async () => {
  guardar(db, refresco());
  const falso = join(carpeta, 'falso.db');
  writeFileSync(falso, 'esto no es una base de datos, solo texto de relleno '.repeat(50));
  await assert.rejects(prepararRestauracion(db, ruta, falso, join(carpeta, 'previas')), /no es un respaldo/);
  assert.equal(listar(db).length, 1);
  assert.equal(readdirSync(carpeta).some((a) => a.includes('entrante')), false);
});

test('la sugerencia tolera falta de internet y productos desconocidos', async () => {
  const con = (cuerpo: unknown, status = 200) => (async () => new Response(JSON.stringify(cuerpo), { status })) as typeof fetch;
  assert.deepEqual(await sugerir('7501000000001', con({ product: { product_name: 'Galletas', brands: 'Uno, Dos' } })), {
    nombre: 'Galletas',
    marca: 'Uno',
  });
  assert.equal(await sugerir('7501000000001', con({}, 404)), null);
  assert.equal(await sugerir('7501000000001', (async () => { throw new Error('sin red'); }) as typeof fetch), null);
});
