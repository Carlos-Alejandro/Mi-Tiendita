import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, beforeEach, test } from 'node:test';
import { abrirBase, type Base } from './base.ts';
import { abrirTurno } from './caja.ts';
import { guardar as guardarUsuario } from './usuarios.ts';
import { guardarProveedor } from './compras.ts';
import { guardar } from './productos.ts';
import { productos } from './reportes.ts';
import { cancelar, cobrar } from './ventas.ts';

let db: Base;
beforeEach(() => {
  if (db?.open) db.close();
  db = abrirBase(':memory:');
  abrirTurno(db, { usuarioId: guardarUsuario(db, { nombre: 'Ana', rol: 'dueno', activo: true, pin: '1234' }).id, fondo: 0 });
});
after(() => db.close());

/** Crea un producto registrado hace `dias` días. */
function producto(nombre: string, stockInicial: number, dias: number, cambios = {}) {
  const codigo = String(7500000000000 + Math.floor(Math.random() * 1e9));
  const proveedorId = guardarProveedor(db, { nombre: `Prov ${nombre}`, diasEntrega: 2, diasEntrePedidos: 7 }).id;
  const p = guardar(db, {
    nombre,
    costo: 1400,
    stockInicial,
    proveedorId,
    presentaciones: [{ codigo, nombre: 'Pieza', factor: 1, precioVenta: 1900 }],
    ...cambios,
  });
  db.prepare("update productos set creado_en = datetime('now', ?) where id = ?").run(`-${dias} days`, p.id);
  return { ...p, codigo };
}

function vender(codigo: string, cantidad: number, haceDias: number, precio = 1900) {
  const id = randomUUID();
  cobrar(db, { id, totalVisto: precio * cantidad, metodoPago: 'efectivo', renglones: [{ codigo, cantidad }] });
  db.prepare("update ventas set creada_en = datetime('now', ?) where id = ?").run(`-${haceDias} days`, id);
  return id;
}
const de = (nombre: string) => productos(db).productos.find((p) => p.nombre === nombre)!;

test('el refresco de ejemplo del PDF da los mismos números', () => {
  const p = producto('Refresco', 102, 60);
  for (let dia = 0; dia < 30; dia++) vender(p.codigo, 3, dia);
  const r = de('Refresco');
  assert.equal(r.piezas, 90);
  assert.equal(r.stock, 12);
  assert.equal(r.ganancia, 45000);
  assert.equal(r.margen, 26.3);
  assert.equal(r.diasParaAgotarse, 4);
  assert.equal(r.comprarYa, true);
  assert.equal(r.sugerido, 21);
});

test('con una pieza más en stock todavía no toca comprar', () => {
  const p = producto('Refresco', 103, 60);
  for (let dia = 0; dia < 30; dia++) vender(p.codigo, 3, dia);
  assert.equal(de('Refresco').comprarYa, false);
});

test('no cuentan las ventas canceladas ni las de hace más de 30 días', () => {
  const p = producto('Refresco', 100, 90);
  vender(p.codigo, 5, 31);
  cancelar(db, vender(p.codigo, 7, 1));
  vender(p.codigo, 2, 1);
  assert.equal(de('Refresco').piezas, 2);
  assert.equal(de('Refresco').ganancia, 1000);
});

test('subir precio y costo no cambia la ganancia de ayer', () => {
  const p = producto('Refresco', 10, 60);
  vender(p.codigo, 1, 1);
  guardar(db, {
    id: p.id,
    nombre: 'Refresco',
    costo: 2400,
    presentaciones: [{ ...p.presentaciones[0]!, precioVenta: 2500 }],
  });
  assert.equal(de('Refresco').ganancia, 500);
});

test('un producto nuevo se divide entre sus días reales', () => {
  const p = producto('Nuevo', 20, 5);
  vender(p.codigo, 10, 1);
  assert.equal(de('Nuevo').diasParaAgotarse, 5);
});

test('sin ventas no hay margen ni sugerencia; lo desactivado solo aparece si se vendió', () => {
  producto('Quieto', 5, 60);
  producto('Apagado', 5, 60, { activo: false });
  const vendido = producto('Vendido', 5, 60);
  vender(vendido.codigo, 5, 1);
  db.prepare('update productos set activo = 0 where id = ?').run(vendido.id);
  const quieto = de('Quieto');
  assert.deepEqual(
    [quieto.piezas, quieto.margen, quieto.diasParaAgotarse, quieto.comprarYa, quieto.sugerido],
    [0, null, null, false, 0],
  );
  assert.equal(de('Apagado'), undefined);
  assert.equal(de('Vendido').ganancia, 2500);
  assert.equal(de('Vendido').comprarYa, false);
});

test('sin ninguna venta el reporte lo dice', () => {
  assert.deepEqual(productos(db), { diasConVentas: null, productos: [] });
});
