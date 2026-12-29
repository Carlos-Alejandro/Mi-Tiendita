import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirBase } from './base.ts';
import { guardar, porNombre } from './productos.ts';

test('busca por nombre o marca sin importar acentos, solo activos', () => {
  const db = abrirBase(':memory:');
  let n = 100;
  const crear = (nombre: string, marca = '', activo = true) =>
    guardar(db, {
      nombre,
      marca,
      activo,
      costo: 1,
      presentaciones: [{ codigo: String(n++), nombre: 'Pieza', factor: 1, precioVenta: 1 }],
    });
  crear('Puré de tomate', 'Del Fuerte');
  crear('Tomate');
  crear('Tomate viejo', '', false);
  crear('Limón');
  const nombres = (t: string) => porNombre(db, t).map((p) => p.nombre);
  assert.deepEqual(nombres('TOMATE'), ['Tomate', 'Puré de tomate']);
  assert.deepEqual(nombres('limon'), ['Limón']);
  assert.deepEqual(nombres('fuerte pure'), ['Puré de tomate']);
  assert.deepEqual(nombres('  '), []);
  db.close();
});
