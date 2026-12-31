import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diaLocal } from '../compartido/fecha.ts';

const utc = (...partes: [number, number, number, number]) => new Date(...partes).toISOString().slice(0, 19).replace('T', ' ');

test('nombra el día según la fecha de esta PC', () => {
  const hoy = new Date(2027, 0, 1, 9);
  assert.equal(diaLocal(utc(2027, 0, 1, 0), hoy), 'Hoy, viernes 1 de enero');
  assert.equal(diaLocal(utc(2026, 11, 31, 23), hoy), 'Ayer, jueves 31 de diciembre de 2026');
  assert.equal(diaLocal(utc(2026, 11, 29, 14), hoy), 'Martes 29 de diciembre de 2026');
  assert.equal(diaLocal(utc(2026, 11, 29, 14), new Date(2026, 11, 31)), 'Martes 29 de diciembre');
});
