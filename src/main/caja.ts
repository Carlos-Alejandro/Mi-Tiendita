import { z } from 'zod';
import type { Corte, CorteCerrado, Metodo } from '../compartido/caja.ts';
import type { Sesion } from '../compartido/usuario.ts';
import type { Base } from './base.ts';

const Centavos = z.number('Escribe una cantidad en pesos').int().nonnegative('La cantidad no puede ser negativa');
const Apertura = z.object({ usuarioId: z.number('Elige quién cobra').int(), fondo: Centavos });

/** El turno abierto con quien lo abrió; las ventas se guardan a su nombre. */
export function turnoDe(db: Base): { id: number; usuarioId: number } {
  const t = db.prepare('select id, usuario_id as usuarioId from cortes where cerrado_en is null').get();
  if (!t) throw new Error('Primero abre un turno en la caja');
  return t as { id: number; usuarioId: number };
}

/** El dinero del cajón responde a una sola persona: nadie más cobra en su turno. */
export function exigirTurnoPropio(db: Base, quien: Sesion) {
  if (turnoDe(db).usuarioId !== quien.id) throw new Error(`El turno abierto es de ${turnoAbierto(db)!.cajero}`);
}

export function turnoAbierto(db: Base): Corte | null {
  const c = db
    .prepare(
      `select c.id, c.usuario_id as usuarioId, u.nombre as cajero, c.abierto_en as abiertoEn, c.fondo
       from cortes c join usuarios u on u.id = c.usuario_id where c.cerrado_en is null`,
    )
    .get() as Omit<Corte, 'ventas' | 'esperado'> | undefined;
  if (!c) return null;

  const filas = db
    .prepare(
      `select metodo_pago as metodo,
              sum(case when corte_id = :id then total else 0 end)
            - sum(case when cancelada_corte_id = :id then total else 0 end) as neto
       from ventas where corte_id = :id or cancelada_corte_id = :id group by metodo_pago`,
    )
    .all({ id: c.id }) as { metodo: Metodo; neto: number }[];
  const ventas: Record<Metodo, number> = { efectivo: 0, tarjeta: 0, transferencia: 0 };
  for (const f of filas) ventas[f.metodo] = f.neto;
  return { ...c, ventas, esperado: c.fondo + ventas.efectivo };
}

export function abrirTurno(db: Base, entrada: unknown): Corte {
  const d = Apertura.parse(entrada);
  return db.transaction(() => {
    if (turnoAbierto(db)) throw new Error('Ya hay un turno abierto');
    db.prepare('insert into cortes (usuario_id, fondo) values (?, ?)').run(d.usuarioId, d.fondo);
    return turnoAbierto(db)!;
  })();
}

export function cerrarTurno(db: Base, entrada: unknown): CorteCerrado {
  const contado = Centavos.parse(entrada);
  return db.transaction(() => {
    const turno = turnoAbierto(db);
    if (!turno) throw new Error('No hay un turno abierto');
    db.prepare("update cortes set cerrado_en = datetime('now'), esperado = ?, contado = ? where id = ?").run(
      turno.esperado,
      contado,
      turno.id,
    );
    return { ...turno, contado };
  })();
}
