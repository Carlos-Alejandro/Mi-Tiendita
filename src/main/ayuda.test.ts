import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AYUDA, temaDe } from '../compartido/ayuda.ts';
import { pesaDemasiado } from '../compartido/peso.ts';
import { noSeParte } from '../compartido/producto.ts';
import { abrirBase } from './base.ts';
import { abrirTurno, exigirTurnoPropio } from './caja.ts';
import { entrar, guardar } from './usuarios.ts';

const mensaje = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('Se esperaba un aviso');
};

test('cada aviso que traba al cajero lleva a su ayuda', () => {
  const db = abrirBase(':memory:');
  const ana = guardar(db, { nombre: 'Ana', rol: 'dueno', activo: true, pin: '1234' });
  const beto = guardar(db, { nombre: 'Beto', rol: 'cajero', activo: true, pin: '2222' });
  abrirTurno(db, { usuarioId: ana.id, fondo: 0 });
  assert.equal(temaDe(mensaje(() => exigirTurnoPropio(db, beto))), 'turno-ajeno');
  const fallar = () => mensaje(() => entrar(db, { usuarioId: beto.id, pin: '0000' }));
  for (let i = 0; i < 6; i++) assert.equal(temaDe(fallar()), 'pin');
  db.close();

  assert.equal(temaDe(noSeParte('Chocolate')), 'corregir');
  assert.equal(temaDe(pesaDemasiado('Tomate')), 'peso');
  assert.equal(temaDe('El código 123 no está registrado; pídele al dueño que lo agregue'), 'producto');
  assert.equal(temaDe('Windows no encuentra la impresora "X"'), 'impresora');
  assert.equal(temaDe('Faltan $5.00 para completar el pago'), undefined);
});

test('los temas no se repiten', () => {
  const ids = AYUDA.flatMap((g) => g.temas.map((t) => t.id));
  assert.equal(new Set(ids).size, ids.length);
});
