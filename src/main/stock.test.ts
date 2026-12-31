import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirBase } from './base.ts';
import { guardar, obtener } from './productos.ts';
import { moverStock } from './stock.ts';

test('vender todo por partes deja el stock en cero, sin restos de decimales', () => {
  const db = abrirBase(':memory:');
  const { id } = guardar(db, {
    nombre: 'Tomate',
    costo: 1000,
    stockInicial: 1,
    presentaciones: [{ codigo: '10', nombre: 'Kilo', factor: 1, precioVenta: 2000 }],
  });
  for (const kilos of [0.7, 0.1, 0.1, 0.1]) moverStock(db, id, 'venta', -kilos, null);
  const { stock } = obtener(db, id)!;
  assert.ok(stock === 0, `quedó ${stock}`);
});
