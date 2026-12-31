import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { TITULOS } from '../compartido/importacion.ts';
import { abrirBase, type Base } from './base.ts';
import { escribirExcel, leerExcel, type Celda } from './excel.ts';
import { importar, revisar } from './importar.ts';
import { buscar, guardar, listar } from './productos.ts';

let db: Base;
beforeEach(() => (db = abrirBase(':memory:')));
afterEach(() => db.close());

const hoja = (...filas: Celda[][]) => leerExcel(escribirExcel([TITULOS, ...filas]));

test('lo escrito en Excel se lee igual, con acentos, símbolos y huecos', () => {
  const filas: Celda[][] = [['Código', 'Ñandú & <Cía> "x"'], ['012345678905', null, 19.99], [null, ' a ', 7501055333950]];
  assert.deepEqual(leerExcel(escribirExcel(filas)), [
    { numero: 1, celdas: filas[0] },
    { numero: 2, celdas: filas[1] },
    { numero: 3, celdas: [null, ' a ', 7501055333950] },
  ]);
  assert.throws(() => leerExcel(Buffer.from('codigo,nombre\n1,a')), /Libro de Excel/);
});

test('importa con stock inicial, unidad y código interno', () => {
  const filas = hoja(
    [7501055333950, 'Bebida', 'Pieza', 18, 21, 5, 'Del Valle', 'Bebidas'],
    ['2000000000015', 'Pan', null, '$4.50', '$1,007.00', null],
    [null, 'Tomate', 'kg', 45.3333333, 65, 4.75],
  );
  const r = revisar(db, filas);
  assert.deepEqual([r.nuevos, r.sinStock, r.errores], [3, 1, []]);
  assert.equal(importar(db, filas), 3);
  const [bebida, pan, tomate] = listar(db);
  assert.deepEqual([bebida!.costo, bebida!.stock, bebida!.marca, bebida!.categoria], [1800, 5, 'Del Valle', 'Bebidas']);
  assert.equal(bebida!.presentaciones[0]!.codigo, '7501055333950');
  assert.deepEqual([pan!.costo, pan!.presentaciones[0]!.precioVenta], [450, 100700]);
  assert.deepEqual([tomate!.costo, tomate!.stock, tomate!.presentaciones[0]!.nombre], [4533.33, 4.75, 'Kilo']);
  // El primer código interno ya lo traía el pan
  assert.equal(tomate!.presentaciones[0]!.codigo, '2000000000022');
  assert.equal(db.prepare('select sum(cantidad) from movimientos').pluck().get(), 9.75);
});

test('importar dos veces no duplica ni cambia lo registrado', () => {
  guardar(db, { nombre: 'Mi refresco', costo: 100, presentaciones: [{ codigo: '7501000000001', nombre: 'Pieza', factor: 1, precioVenta: 1900 }] });
  const filas = hoja(['7501000000001', 'Otro nombre', null, 14, 25, 9], [null, 'Tomate', 'Kilo', 45, 65, 5]);
  assert.equal(importar(db, filas), 1);
  assert.equal(importar(db, filas), 0);
  assert.equal(revisar(db, filas).yaRegistrados, 2);
  assert.equal(listar(db).length, 2);
  assert.deepEqual(buscar(db, '7501000000001')!.producto.nombre, 'Mi refresco');
});

test('señala cada fila con error e importa las demás', () => {
  const filas = hoja(
    ['7501000000001', 'Bueno', null, 14, 19, 1],
    ['7501000000001', 'Repetido', null, 14, 19, 1],
    ['7.50106E+12', 'Recortado', null, 14, 19, 1],
    [7501060000000, 'Recortado 2', null, 14, 19, 1],
    ['7501000000002', 'Coma decimal', null, 14, '19,50', 1],
    ['7501000000003', 'Sin costo', null, null, 19, 1],
    ['7501000000004', 'Negativo', null, 14, 19, -3],
    ['7501000000005', 'Caja', 'Caja', 14, 19, 1],
    ['7501000000006', null, null, 14, 19, 1],
    ['7501000000007', 'Precio cero', null, 14, 0, 1],
    [null, 'Pan', null, 1, 2, 1],
    [null, 'PAN', null, 1, 2, 1],
    ['7501000000008', 'Barato', null, 14, 10, 1],
  );
  const { errores, avisos, nuevos } = revisar(db, filas);
  assert.deepEqual(errores.map((e) => e.fila), [3, 4, 5, 6, 7, 8, 9, 10, 11, 13]);
  const partes = [/repite en la fila 2/, /incompleto/, /incompleto/, /precio no es un número: 19,50/, /Falta el costo/, /stock no puede ser negativo/, /Pieza o Kilo, no "Caja"/, /nombre/, /mayor que cero/, /repite en la fila 12/];
  partes.forEach((p, i) => assert.match(errores[i]!.mensaje, p));
  assert.deepEqual(avisos.map((a) => a.nombre), ['Barato']);
  assert.equal(nuevos, 3);
  assert.equal(importar(db, filas), 3);
});

test('recupera los ceros que Excel quita a un código numérico válido', () => {
  const filas = hoja([12345678905, 'UPC', null, 1, 2, 1], [12345678901, 'Propio', null, 1, 2, 1]);
  assert.equal(revisar(db, filas).cerosRecuperados, 1);
  importar(db, filas);
  assert.ok(buscar(db, '012345678905'));
  assert.ok(buscar(db, '12345678901'));
});

test('acepta otros títulos y avisa si falta uno', () => {
  const otra = (...f: Celda[][]) => leerExcel(escribirExcel(f));
  const filas = otra(['PRODUCTO', 'Existencias', 'Precio de venta', 'Código de barras', 'Costo'], ['Sal', 3, 15, '7501000000001', 9]);
  assert.equal(importar(db, filas), 1);
  assert.equal(listar(db)[0]!.stock, 3);
  assert.throws(() => revisar(db, otra(['Nombre', 'Costo'], ['Sal', 9])), /falta el título: Precio con IVA/);
  assert.throws(() => revisar(db, otra(TITULOS)), /no tiene productos/);
});
