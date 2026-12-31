import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import { importe } from '../compartido/caja.ts';
import { stockEntero, unidadDe, unidadStock } from '../compartido/producto.ts';
import { abrirBase, type Base } from './base.ts';
import { abrirTurno } from './caja.ts';
import { registrar } from './compras.ts';
import { ajustar } from './inventario.ts';
import { buscar, guardar } from './productos.ts';
import { guardar as guardarUsuario } from './usuarios.ts';
import { cobrar } from './ventas.ts';

let db: Base;
const forma = (codigo: string, nombre: string, factor = 1, precioVenta = 1600) => ({ codigo, nombre, factor, precioVenta });
const vender = (codigo: string, cantidad: number, precio = 1600) =>
  cobrar(db, { id: randomUUID(), totalVisto: importe(precio, cantidad), metodoPago: 'efectivo', renglones: [{ codigo, cantidad }] });
const stock = (codigo: string) => buscar(db, codigo)!.producto.stock;

beforeEach(() => {
  db = abrirBase(':memory:');
  abrirTurno(db, { usuarioId: guardarUsuario(db, { nombre: 'Ana', rol: 'dueno', activo: true, pin: '1234' }).id, fondo: 0 });
  guardar(db, { nombre: 'Chocolate', costo: 1100, stockInicial: 30, presentaciones: [forma('10', 'Pieza'), forma('11', 'Caja', 12)] });
  guardar(db, { nombre: 'Tomate', costo: 1000, stockInicial: 5, presentaciones: [forma('20', 'kilo'), forma('21', 'Pieza', 0.15)] });
});
afterEach(() => db.close());

test('reconoce la unidad por el nombre de la presentación', () => {
  assert.deepEqual(['Kilo', 'kilo ', 'Pieza', 'Caja 24'].map(unidadDe), ['kilo', 'kilo', 'pieza', 'pieza']);
  assert.equal(unidadStock([{ nombre: 'Pieza', factor: 0.15 }, { nombre: 'Kilo', factor: 1 }]), 'kilo');
  assert.equal(stockEntero([{ nombre: 'Cajetilla', factor: 1 }, { nombre: 'Suelto', factor: 0.05 }]), false);
});

test('una pieza o una caja no se venden ni se compran partidas', () => {
  for (const codigo of ['10', '11', '21']) assert.throws(() => vender(codigo, 0.5), /se cuenta entero/);
  assert.throws(() => registrar(db, { proveedorId: null, renglones: [{ codigo: '11', cantidad: 1.5, costo: 100 }] }), /se cuenta entero/);
  assert.equal(stock('10'), 30);
  vender('11', 1);
  vender('21', 2);
  assert.deepEqual([stock('10'), stock('20')], [18, 4.7]);
});

test('no se cobran más de 50 kilos de un producto', () => {
  assert.throws(() => vender('20', 300), /pasa de 50 kilos/);
  assert.equal(stock('20'), 5);
  assert.equal(vender('20', 50).total, 80000);
});

test('los kilos aceptan fracciones', () => {
  assert.equal(vender('20', 0.3).total, 480);
  assert.equal(stock('20'), 4.7);
});

test('el stock de lo que va por pieza se captura entero', () => {
  const chocolate = buscar(db, '10')!.producto.id;
  assert.throws(() => ajustar(db, { productoId: chocolate, ajuste: { tipo: 'conteo', contado: 3.5 } }), /se cuenta entero/);
  assert.throws(() => ajustar(db, { productoId: chocolate, ajuste: { tipo: 'merma', perdido: 0.5 } }), /se cuenta entero/);
  assert.equal(ajustar(db, { productoId: buscar(db, '20')!.producto.id, ajuste: { tipo: 'conteo', contado: 3.5 } }), 3.5);
  assert.throws(() => guardar(db, { nombre: 'Atún', costo: 1, stockInicial: 1.5, presentaciones: [forma('40', 'Pieza')] }), /se cuenta entero/);
});
