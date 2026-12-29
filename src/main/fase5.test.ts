import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, mock, test } from 'node:test';
import type { Venta } from '../compartido/caja.ts';
import type { DatosUsuario } from '../compartido/usuario.ts';
import { abrirBase, type Base } from './base.ts';
import { abrirTurno, exigirTurnoPropio } from './caja.ts';
import { MIGRACIONES } from './esquema.ts';
import { guardar as guardarProducto } from './productos.ts';
import { htmlTicket } from './ticket.ts';
import { crearDueno, entrar, estado, exigirPinDeDueno, guardar, listar, sesionDe } from './usuarios.ts';
import { cobrar, recientes } from './ventas.ts';

const cajero = (d: Partial<DatosUsuario> = {}) => ({ nombre: 'Beto', rol: 'cajero' as const, activo: true, pin: '2222', ...d });
let db: Base;
let dueno: number;

beforeEach(() => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  db = abrirBase(':memory:');
  dueno = crearDueno(db, { nombre: 'Ana', pin: '1111' }).id;
});
afterEach(() => {
  // Los intentos fallidos se recuerdan entre tests; un acierto los borra
  mock.timers.tick(60_000);
  exigirPinDeDueno(db, '1111');
  entrar(db, { usuarioId: dueno, pin: '1111' });
  mock.timers.reset();
  db.close();
});

test('el dueño se crea una sola vez', () => {
  assert.equal(estado(db).configurado, true);
  assert.throws(() => crearDueno(db, { nombre: 'Otro', pin: '9999' }), /Ya hay un dueño/);
});

test('una base de la fase 2 conserva a quien cobraba y lo vuelve dueño', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'tiendita-migra-'));
  const ruta = join(carpeta, 'v2.db');
  const vieja = new Database(ruta);
  for (const sql of MIGRACIONES.slice(0, 2)) vieja.exec(sql);
  vieja.pragma('user_version = 2');
  vieja.exec("insert into usuarios (nombre) values ('Alejandro'); insert into cortes (usuario_id, fondo) values (1, 25000)");
  vieja.close();

  const nueva = abrirBase(ruta);
  assert.deepEqual(estado(nueva), { configurado: false, usuarios: [{ id: 1, nombre: 'Alejandro' }] });
  assert.throws(() => entrar(nueva, { usuarioId: 1, pin: '1111' }), /no tiene PIN/);
  assert.deepEqual(crearDueno(nueva, { usuarioId: 1, pin: '1111' }), { id: 1, nombre: 'Alejandro', rol: 'dueno' });
  exigirTurnoPropio(nueva, sesionDe(nueva, 1)!);
  nueva.close();
  rmSync(carpeta, { recursive: true });
});

test('el PIN no se guarda legible y solo entra el correcto', () => {
  const guardado = db.prepare('select pin_hash from usuarios').pluck().get() as string;
  assert.ok(!guardado.includes('1111'));
  assert.equal(entrar(db, { usuarioId: dueno, pin: '1111' }).nombre, 'Ana');
  assert.throws(() => entrar(db, { usuarioId: dueno, pin: '1112' }), /no es correcto/);
  assert.throws(() => entrar(db, { usuarioId: dueno, pin: '11' }), /4 dígitos/);
});

test('cinco fallos obligan a esperar, aun con el PIN correcto', () => {
  for (let i = 0; i < 5; i++) assert.throws(() => entrar(db, { usuarioId: dueno, pin: '0000' }), /no es correcto/);
  assert.throws(() => entrar(db, { usuarioId: dueno, pin: '1111' }), /Espera 30 segundos/);
  mock.timers.tick(30_000);
  entrar(db, { usuarioId: dueno, pin: '1111' });
});

test('el PIN de un cajero no autoriza lo del dueño', () => {
  guardar(db, cajero());
  assert.throws(() => exigirPinDeDueno(db, '2222'), /no es el PIN del dueño/);
  exigirPinDeDueno(db, '1111');
});

test('siempre queda un dueño', () => {
  const ana = { id: dueno, nombre: 'Ana', activo: true };
  assert.throws(() => guardar(db, { ...ana, rol: 'cajero' }), /al menos un dueño/);
  assert.throws(() => guardar(db, { ...ana, rol: 'dueno', activo: false }), /al menos un dueño/);
  assert.equal(sesionDe(db, dueno)!.rol, 'dueno');
});

test('usuarios: sin nombres repetidos, con PIN, y editar conserva el PIN', () => {
  const beto = guardar(db, cajero());
  assert.throws(() => guardar(db, cajero({ nombre: ' beto ' })), /Ya existe/);
  assert.throws(() => guardar(db, cajero({ nombre: ' ' })), /Escribe el nombre/);
  assert.throws(() => guardar(db, cajero({ nombre: 'Caro', pin: undefined })), /Escribe un PIN/);
  guardar(db, cajero({ id: beto.id, nombre: 'Beto L.', pin: undefined }));
  assert.equal(entrar(db, { usuarioId: beto.id, pin: '2222' }).nombre, 'Beto L.');
  guardar(db, cajero({ id: beto.id, activo: false }));
  assert.throws(() => entrar(db, { usuarioId: beto.id, pin: '2222' }), /Elige tu nombre/);
  assert.equal(sesionDe(db, beto.id), null);
  assert.equal(listar(db).length, 2);
});

test('cada quien cobra en su turno y el cajero solo ve sus ventas', () => {
  const beto = guardar(db, cajero());
  abrirTurno(db, { usuarioId: beto.id, fondo: 0 });
  assert.throws(() => exigirTurnoPropio(db, sesionDe(db, dueno)!), /El turno abierto es de Beto/);
  exigirTurnoPropio(db, sesionDe(db, beto.id)!);
  assert.throws(() => guardar(db, cajero({ id: beto.id, activo: false })), /cierra el turno de Beto/);

  guardarProducto(db, {
    nombre: 'Leche',
    costo: 3500,
    stockInicial: 5,
    presentaciones: [{ codigo: '1', nombre: 'Pieza', factor: 1, precioVenta: 4000 }],
  });
  cobrar(db, { id: randomUUID(), totalVisto: 4000, metodoPago: 'efectivo', renglones: [{ codigo: '1', cantidad: 1 }] });
  assert.equal(recientes(db, beto.id)[0]!.articulos[0]!.importe, 4000);
  assert.equal(recientes(db, dueno).length, 0);
  assert.equal(recientes(db).length, 1);
});

test('el ticket lleva total, cambio y nombres sin interpretar como HTML', () => {
  const venta: Venta = {
    id: 'x',
    total: 1625,
    metodoPago: 'efectivo',
    cancelada: false,
    creadaEn: '2026-12-29 19:30:00',
    usuarioId: 1,
    cajero: 'Ana',
    articulos: [{ nombre: 'Jabón <b>Ñ</b> & más', presentacion: 'Kilo', cantidad: 0.25, importe: 1625 }],
  };
  const html = htmlTicket(venta, { tienda: 'Mi Tiendita', ancho: 58 }, 2000);
  assert.match(html, /Jabón &lt;b&gt;Ñ&lt;\/b&gt; &amp; más/);
  assert.match(html, /0\.25 × Kilo/);
  assert.match(html, /\$16\.25/);
  assert.match(html, /Cambio<\/span><span>\$3\.75/);
  // Al reimprimir ya no se sabe con cuánto pagaron
  assert.doesNotMatch(htmlTicket(venta, { tienda: 'Mi Tiendita', ancho: 58 }), /Cambio/);
});
