import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { DatosDueno, DatosUsuario, Pin, type EstadoAcceso, type Sesion, type Usuario } from '../compartido/usuario.ts';
import type { Base } from './base.ts';

const Entrada = z.object({ usuarioId: z.number('Elige tu nombre').int(), pin: Pin });

const INTENTOS = 5;
const ESPERA = 30_000;

type Fila = { id: number; nombre: string; rol: Sesion['rol']; activo: number; pin: string | null };
const CONSULTA = 'select id, nombre, rol, activo, pin_hash as pin from usuarios';

const filas = (db: Base) => db.prepare(`${CONSULTA} order by nombre collate nocase`).all() as Fila[];
const aSesion = ({ id, nombre, rol }: Fila): Sesion => ({ id, nombre, rol });

export function listar(db: Base): Usuario[] {
  return filas(db).map((f) => ({ ...aSesion(f), activo: !!f.activo, tienePin: f.pin !== null }));
}

export function sesionDe(db: Base, id: number): Sesion | null {
  const f = db.prepare(`${CONSULTA} where id = ? and activo = 1`).get(id) as Fila | undefined;
  return f ? aSesion(f) : null;
}

const duenos = (db: Base) => filas(db).filter((f) => f.activo && f.rol === 'dueno' && f.pin);

export function estado(db: Base): Pick<EstadoAcceso, 'configurado' | 'usuarios'> {
  return {
    configurado: duenos(db).length > 0,
    usuarios: filas(db)
      .filter((f) => f.activo)
      .map(({ id, nombre }) => ({ id, nombre })),
  };
}

export function guardar(db: Base, entrada: unknown): Usuario {
  const d = DatosUsuario.parse(entrada);
  return db.transaction(() => {
    const todos = filas(db);
    if (todos.some((u) => u.id !== d.id && u.nombre.toLowerCase() === d.nombre.toLowerCase())) {
      throw new Error(`Ya existe "${d.nombre}"`);
    }
    const previo = todos.find((u) => u.id === d.id);
    if (d.id !== undefined && !previo) throw new Error('No se encontró a esa persona');
    const pin = d.pin ? cifrar(d.pin) : (previo?.pin ?? null);
    if (d.activo && !pin) throw new Error('Escribe un PIN de 4 dígitos');
    if (previo && !d.activo && db.prepare('select 1 from cortes where cerrado_en is null and usuario_id = ?').get(previo.id)) {
      throw new Error(`Primero cierra el turno de ${previo.nombre}`);
    }

    let id = d.id;
    if (id === undefined) {
      const r = db
        .prepare('insert into usuarios (nombre, rol, activo, pin_hash) values (?, ?, ?, ?)')
        .run(d.nombre, d.rol, Number(d.activo), pin);
      id = Number(r.lastInsertRowid);
    } else {
      db.prepare('update usuarios set nombre = ?, rol = ?, activo = ?, pin_hash = ? where id = ?').run(
        d.nombre,
        d.rol,
        Number(d.activo),
        pin,
        id,
      );
    }
    // Sin un dueño nadie podría volver a dar permisos
    if (!duenos(db).length) throw new Error('Debe quedar al menos un dueño activo');
    return listar(db).find((u) => u.id === id)!;
  })();
}

export function crearDueno(db: Base, entrada: unknown): Sesion {
  const d = DatosDueno.parse(entrada);
  if (duenos(db).length) throw new Error('Ya hay un dueño; entra con tu PIN');
  const nombre = d.usuarioId === undefined ? d.nombre : sesionDe(db, d.usuarioId)?.nombre;
  const { id } = guardar(db, { id: d.usuarioId, nombre: nombre ?? '', rol: 'dueno', activo: true, pin: d.pin });
  return sesionDe(db, id)!;
}

export function entrar(db: Base, entrada: unknown): Sesion {
  const { usuarioId, pin } = Entrada.parse(entrada);
  const f = filas(db).find((u) => u.id === usuarioId && u.activo);
  if (!f) throw new Error('Elige tu nombre');
  if (!f.pin) throw new Error(`${f.nombre} todavía no tiene PIN; el dueño se lo asigna en Usuarios`);
  comprobar(`usuario ${f.id}`, pin, [f.pin], 'El PIN no es correcto');
  return aSesion(f);
}

/** Acepta el PIN de cualquier dueño activo. */
export function exigirPinDeDueno(db: Base, pin: string) {
  comprobar('dueno', pin, duenos(db).map((d) => d.pin!), 'Ese no es el PIN del dueño');
}

function cifrar(pin: string): string {
  const sal = randomBytes(16);
  return `${sal.toString('hex')}:${scryptSync(pin, sal, 32).toString('hex')}`;
}

function coincide(pin: string, guardado: string): boolean {
  const [sal, hash] = guardado.split(':').map((h) => Buffer.from(h, 'hex'));
  return timingSafeEqual(scryptSync(pin, sal!, 32), hash!);
}

// Con 4 dígitos hay pocas combinaciones: sin esta pausa se podrían probar todas
const fallos = new Map<string, { veces: number; hasta: number }>();

function comprobar(clave: string, pin: string, guardados: string[], mensaje: string) {
  const f = fallos.get(clave) ?? { veces: 0, hasta: 0 };
  const faltan = Math.ceil((f.hasta - Date.now()) / 1000);
  if (faltan > 0) throw new Error(`Demasiados intentos. Espera ${faltan} segundos.`);
  if (guardados.some((g) => coincide(pin, g))) return void fallos.delete(clave);
  const veces = f.veces + 1;
  fallos.set(clave, veces < INTENTOS ? { veces, hasta: 0 } : { veces: 0, hasta: Date.now() + ESPERA });
  throw new Error(mensaje);
}
