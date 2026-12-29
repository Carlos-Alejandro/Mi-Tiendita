import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { abrirBase, type Base } from './base.ts';
import { guardarProveedor, listarProveedores, recientes, registrar } from './compras.ts';
import { ajustar, movimientos } from './inventario.ts';
import { buscar, guardar } from './productos.ts';

const PIEZA = '7501000000001';
const CAJA = '7501000000002';
let db: Base;

beforeEach(() => {
  if (db?.open) db.close();
  db = abrirBase(':memory:');
});
after(() => db.close());

const crear = (stockInicial: number) =>
  guardar(db, {
    nombre: 'Refresco',
    costo: 1400,
    stockInicial,
    presentaciones: [
      { codigo: PIEZA, nombre: 'Pieza', factor: 1, precioVenta: 1900 },
      { codigo: CAJA, nombre: 'Caja 24', factor: 24, precioVenta: 42000 },
    ],
  });
const refresco = () => buscar(db, PIEZA)!.producto;
const proveedor = (nombre = 'Distribuidora') => guardarProveedor(db, { nombre, diasEntrega: 2, diasEntrePedidos: 7 });
const cuadra = () =>
  assert.equal(db.prepare('select sum(cantidad) from movimientos').pluck().get(), refresco().stock);

test('una compra sube el stock y promedia el costo', () => {
  crear(10);
  registrar(db, { proveedorId: null, renglones: [{ codigo: PIEZA, cantidad: 10, costo: 1600 }] });
  assert.equal(refresco().stock, 20);
  assert.equal(refresco().costo, 1500);
  cuadra();
});

test('comprar por caja suma piezas y reparte el costo', () => {
  crear(0);
  registrar(db, { proveedorId: null, renglones: [{ codigo: CAJA, cantidad: 2, costo: 36000 }] });
  assert.equal(refresco().stock, 48);
  assert.equal(refresco().costo, 1500);
  assert.equal(recientes(db)[0]!.total, 72000);
});

test('con stock en cero o negativo se usa el costo nuevo', () => {
  crear(1);
  ajustar(db, { productoId: refresco().id, ajuste: { tipo: 'merma', perdido: 3 } });
  assert.equal(refresco().stock, -2);
  registrar(db, { proveedorId: null, renglones: [{ codigo: PIEZA, cantidad: 10, costo: 1700 }] });
  assert.equal(refresco().stock, 8);
  assert.equal(refresco().costo, 1700);
  cuadra();
});

test('pieza y caja en la misma compra se promedian en orden', () => {
  crear(0);
  registrar(db, {
    proveedorId: null,
    renglones: [
      { codigo: CAJA, cantidad: 1, costo: 24000 },
      { codigo: PIEZA, cantidad: 24, costo: 2000 },
    ],
  });
  assert.equal(refresco().stock, 48);
  assert.equal(refresco().costo, 1500);
});

test('si un renglón falla no se guarda nada de la compra', () => {
  crear(5);
  const renglones = [
    { codigo: PIEZA, cantidad: 1, costo: 9900 },
    { codigo: '999', cantidad: 1, costo: 100 },
  ];
  assert.throws(() => registrar(db, { proveedorId: null, renglones }), /999 no está registrado/);
  assert.throws(() => registrar(db, { proveedorId: null, renglones: [] }), /al menos un producto/);
  assert.equal(refresco().stock, 5);
  assert.equal(refresco().costo, 1400);
  assert.equal(recientes(db).length, 0);
});

test('la compra asigna proveedor solo si el producto no tenía', () => {
  crear(0);
  const a = proveedor('A');
  const b = proveedor('B');
  for (const p of [a, b]) registrar(db, { proveedorId: p.id, renglones: [{ codigo: PIEZA, cantidad: 1, costo: 1 }] });
  assert.equal(refresco().proveedorId, a.id);
  assert.deepEqual(recientes(db).map((c) => c.proveedor), ['B', 'A']);
});

test('merma resta, conteo fija el stock, y ambos dejan movimiento', () => {
  const { id } = crear(10);
  assert.equal(ajustar(db, { productoId: id, motivo: 'caducado', ajuste: { tipo: 'merma', perdido: 2 } }), 8);
  assert.equal(ajustar(db, { productoId: id, ajuste: { tipo: 'conteo', contado: 11 } }), 11);
  assert.equal(ajustar(db, { productoId: id, ajuste: { tipo: 'conteo', contado: 11 } }), 11);
  assert.deepEqual(
    movimientos(db, id).map((m) => [m.tipo, m.cantidad, m.motivo]),
    [
      ['ajuste', 3, 'conteo'],
      ['merma', -2, 'caducado'],
      ['ajuste', 10, 'stock inicial'],
    ],
  );
  assert.equal(refresco().costo, 1400);
  cuadra();
});

test('rechaza ajustes y proveedores inválidos', () => {
  const { id } = crear(1);
  assert.throws(() => ajustar(db, { productoId: id, ajuste: { tipo: 'merma', perdido: 0 } }), /mayor que cero/);
  assert.throws(() => ajustar(db, { productoId: id, ajuste: { tipo: 'conteo', contado: -1 } }), /negativo/);
  assert.throws(() => ajustar(db, { productoId: 99, ajuste: { tipo: 'conteo', contado: 1 } }), /ya no existe/);
  const p = proveedor();
  assert.throws(() => proveedor('distribuidora'), /Ya existe/);
  assert.equal(guardarProveedor(db, { ...p, telefono: '555' }).telefono, '555');
  assert.equal(listarProveedores(db).length, 1);
});
