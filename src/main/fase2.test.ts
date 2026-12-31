import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import type { Ticket } from '../compartido/caja.ts';
import { abrirBase, type Base } from './base.ts';
import { abrirTurno, anularRetiro, cerrarTurno, retirar, turnoAbierto, turnosCerrados } from './caja.ts';
import { guardar as guardarUsuario } from './usuarios.ts';
import { MIGRACIONES } from './esquema.ts';
import { buscar, guardar } from './productos.ts';
import { cancelar, cobrar, recientes } from './ventas.ts';

const PIEZA = '7501000000001';
const CAJA = '7501000000002';
let db: Base;
let usuarioId: number;

beforeEach(() => {
  if (db?.open) db.close();
  db = abrirBase(':memory:');
  guardar(db, {
    nombre: 'Refresco',
    costo: 1400,
    stockInicial: 48,
    presentaciones: [
      { codigo: PIEZA, nombre: 'Pieza', factor: 1, precioVenta: 1900 },
      { codigo: CAJA, nombre: 'Caja 24', factor: 24, precioVenta: 42000 },
    ],
  });
  usuarioId = guardarUsuario(db, { nombre: 'Ana', rol: 'dueno', activo: true, pin: '1234' }).id;
  abrirTurno(db, { usuarioId, fondo: 50000 });
});
after(() => db.close());

const ticket = (cambios: Partial<Ticket> = {}): Ticket => ({
  id: randomUUID(),
  totalVisto: 3800,
  metodoPago: 'efectivo',
  renglones: [{ codigo: PIEZA, cantidad: 2 }],
  ...cambios,
});
const stock = () => buscar(db, PIEZA)!.producto.stock;
const contar = (tabla: string) => db.prepare(`select count(*) from ${tabla}`).pluck().get();

test('cobrar dos veces el mismo ticket baja el stock una sola vez', () => {
  const t = ticket();
  assert.deepEqual(cobrar(db, t), { repetida: false, total: 3800 });
  assert.deepEqual(cobrar(db, t), { repetida: true, total: 3800 });
  assert.equal(stock(), 46);
  assert.equal(contar('ventas'), 1);
});

test('la caja de 24 descuenta 24 piezas y la venta copia costo y cajero', () => {
  cobrar(db, ticket({ totalVisto: 42000, renglones: [{ codigo: CAJA, cantidad: 1 }] }));
  assert.equal(stock(), 24);
  assert.deepEqual(db.prepare('select importe, factor, costo_unitario from venta_items').get(), {
    importe: 42000,
    factor: 24,
    costo_unitario: 1400,
  });
  assert.equal(recientes(db)[0]!.cajero, 'Ana');
});

test('si algo falla no se guarda nada', () => {
  assert.throws(() => cobrar(db, ticket({ totalVisto: 1 })), /Cambió un precio/);
  const conFalso = [{ codigo: PIEZA, cantidad: 2 }, { codigo: '999', cantidad: 1 }];
  assert.throws(() => cobrar(db, ticket({ renglones: conFalso })), /999 no está registrado/);
  assert.throws(() => cobrar(db, ticket({ renglones: [] })), /vacío/);
  assert.throws(() => cobrar(db, ticket({ renglones: [{ codigo: PIEZA, cantidad: -2 }] })), /mayor que cero/);
  assert.equal(stock(), 48);
  assert.equal(contar('ventas'), 0);
});

test('vende aunque el stock quede negativo', () => {
  cobrar(db, ticket({ totalVisto: 95000, renglones: [{ codigo: PIEZA, cantidad: 50 }] }));
  assert.equal(stock(), -2);
});

test('cancelar regresa el stock una sola vez y deja movimientos', () => {
  const t = ticket();
  cobrar(db, t);
  cancelar(db, t.id);
  assert.equal(stock(), 48);
  assert.throws(() => cancelar(db, t.id), /ya estaba cancelada/);
  assert.equal(stock(), 48);
  assert.equal(recientes(db)[0]!.cancelada, true);
  // El stock siempre es la suma de sus movimientos
  assert.equal(db.prepare('select sum(cantidad) from movimientos').pluck().get(), 48);
});

test('el corte solo espera el efectivo y guarda la diferencia', () => {
  cobrar(db, ticket());
  cobrar(db, ticket({ metodoPago: 'tarjeta' }));
  const cancelada = ticket();
  cobrar(db, cancelada);
  cancelar(db, cancelada.id);
  const turno = turnoAbierto(db)!;
  assert.deepEqual(turno.ventas, { efectivo: 3800, tarjeta: 3800, transferencia: 0 });
  assert.equal(turno.esperado, 53800);
  const cerrado = cerrarTurno(db, 53000);
  assert.equal(cerrado.contado - cerrado.esperado, -800);
  assert.deepEqual(db.prepare('select esperado, contado from cortes').get(), { esperado: 53800, contado: 53000 });
  assert.equal(turnoAbierto(db), null);
});

test('cancelar una venta de otro turno descuenta del turno actual', () => {
  const t = ticket();
  cobrar(db, t);
  cerrarTurno(db, 53800);
  assert.throws(() => cancelar(db, t.id), /abre un turno/);
  abrirTurno(db, { usuarioId, fondo: 10000 });
  cancelar(db, t.id);
  assert.equal(turnoAbierto(db)!.esperado, 6200);
  assert.equal(db.prepare('select esperado from cortes where id = 1').pluck().get(), 53800);
});

test('un retiro baja el efectivo esperado y anularlo lo regresa', () => {
  cobrar(db, ticket());
  assert.equal(retirar(db, { monto: 35000, motivo: ' Repartidor ' }).esperado, 18800);
  const { retiros } = retirar(db, { monto: 800, motivo: 'Bolsas' });
  assert.deepEqual(retiros.map((r) => [r.monto, r.motivo, r.anulado]), [[800, 'Bolsas', false], [35000, 'Repartidor', false]]);
  const turno = anularRetiro(db, retiros[0]!.id);
  assert.deepEqual([turno.retirado, turno.esperado, turno.retiros[0]!.anulado], [35000, 18800, true]);
  assert.throws(() => anularRetiro(db, retiros[0]!.id), /ya no se puede anular/);
  assert.equal(cerrarTurno(db, 18800).esperado, 18800);
  assert.equal(db.prepare('select esperado from cortes').pluck().get(), 18800);
});

test('un turno cerrado conserva sus cifras aunque después se cancele una venta suya', () => {
  const t = ticket();
  const { total } = cobrar(db, t);
  retirar(db, { monto: 1000, motivo: 'Hielo' });
  const { esperado, fondo } = turnoAbierto(db)!;
  assert.deepEqual(turnosCerrados(db), []);
  cerrarTurno(db, esperado - 500);
  abrirTurno(db, { usuarioId: 1, fondo: 100000 });
  cancelar(db, t.id);

  const [cerrado, ...otros] = turnosCerrados(db);
  assert.equal(otros.length, 0);
  assert.deepEqual(
    [cerrado!.fondo, cerrado!.ventas.efectivo, cerrado!.retirado, cerrado!.esperado, cerrado!.contado],
    [fondo, total, 1000, esperado, esperado - 500],
  );
  assert.equal(cerrado!.retiros[0]!.motivo, 'Hielo');
  assert.ok(cerrado!.cerradoEn);
});

test('un retiro exige turno, cantidad y motivo, y no cambia un turno cerrado', () => {
  assert.throws(() => retirar(db, { monto: 0, motivo: 'x' }), /mayor que cero/);
  assert.throws(() => retirar(db, { monto: 100, motivo: '  ' }), /para qué/);
  assert.throws(() => retirar(db, { monto: 50001, motivo: 'x' }), /más de lo que debe haber/);
  const { retiros } = retirar(db, { monto: 50000, motivo: 'Todo' });
  cerrarTurno(db, 0);
  assert.throws(() => retirar(db, { monto: 100, motivo: 'x' }), /No hay un turno/);
  abrirTurno(db, { usuarioId, fondo: 1000 });
  assert.equal(turnoAbierto(db)!.esperado, 1000);
  assert.throws(() => anularRetiro(db, retiros[0]!.id), /ya no se puede anular/);
});

test('sin turno no se cobra, y solo hay un turno a la vez', () => {
  assert.throws(() => abrirTurno(db, { usuarioId, fondo: 0 }), /Ya hay un turno/);
  assert.throws(() => db.prepare('insert into cortes (usuario_id, fondo) values (?, 0)').run(usuarioId), /UNIQUE/);
  cerrarTurno(db, 0);
  assert.throws(() => cobrar(db, ticket()), /abre un turno/);
});

test('una base de la fase 1 se actualiza sin perder productos', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'tiendita-migra-'));
  const ruta = join(carpeta, 'v1.db');
  const vieja = new Database(ruta);
  vieja.exec(MIGRACIONES[0]!);
  vieja.pragma('user_version = 1');
  vieja.exec("insert into productos (nombre, stock) values ('Leche', 5)");
  vieja.close();
  const nueva = abrirBase(ruta);
  assert.equal(nueva.pragma('user_version', { simple: true }), MIGRACIONES.length);
  assert.deepEqual(nueva.prepare('select nombre, stock from productos').all(), [{ nombre: 'Leche', stock: 5 }]);
  assert.equal(nueva.prepare('select count(*) from cortes').pluck().get(), 0);
  nueva.close();
  rmSync(carpeta, { recursive: true, force: true });
});
