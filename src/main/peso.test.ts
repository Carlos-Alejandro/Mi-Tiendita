import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aKilos, cambiarUnidad, sonGramos, unidadDudosa } from '../compartido/peso.ts';

test('cambiar de unidad corrige la equivocada y convierte el peso lógico', () => {
  assert.equal(cambiarUnidad('300', true), 0.3);
  assert.equal(cambiarUnidad('0.3', true), 0.3);
  assert.equal(cambiarUnidad('1.5', true), 1.5);
  assert.equal(cambiarUnidad('2', false), 2);
  assert.equal(cambiarUnidad('300', false), 0.3);
});

test('más de 50 en kilos se toma como gramos', () => {
  assert.deepEqual(['300', '50.5', '50', '2'].map((t) => sonGramos(t, false)), [true, true, false, false]);
  assert.equal(sonGramos('300', true), false);
});

test('avisa de pesos poco probables y rechaza lo que no es número', () => {
  assert.deepEqual([unidadDudosa(300, false), unidadDudosa(2, false), unidadDudosa(0.002, true), unidadDudosa(0.25, true)], [true, false, true, false]);
  assert.deepEqual([aKilos('.35', false), aKilos('250', true)], [0.35, 0.25]);
  for (const t of ['', '1,5', '-2', '3kg']) assert.ok(Number.isNaN(aKilos(t, false)));
});
