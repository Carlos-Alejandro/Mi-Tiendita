import { z } from 'zod';
import { DatosRetiro, type Corte, type CorteCerrado, type Metodo, type Retiro } from '../compartido/caja.ts';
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
    .get() as Omit<Corte, 'ventas' | 'retiros' | 'retirado' | 'esperado'> | undefined;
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

  const retiros = db
    .prepare(
      `select id, monto, motivo, creado_en as creadoEn, anulado_en is not null as anulado
       from retiros where corte_id = ? order by id desc`,
    )
    .all(c.id)
    .map((r) => ({ ...(r as Retiro), anulado: Boolean((r as Retiro).anulado) }));
  const retirado = retiros.reduce((suma, r) => suma + (r.anulado ? 0 : r.monto), 0);
  return { ...c, ventas, retiros, retirado, esperado: c.fondo + ventas.efectivo - retirado };
}

export function abrirTurno(db: Base, entrada: unknown): Corte {
  const d = Apertura.parse(entrada);
  return db.transaction(() => {
    if (turnoAbierto(db)) throw new Error('Ya hay un turno abierto');
    db.prepare('insert into cortes (usuario_id, fondo) values (?, ?)').run(d.usuarioId, d.fondo);
    return turnoAbierto(db)!;
  })();
}

export function retirar(db: Base, entrada: unknown): Corte {
  const d = DatosRetiro.parse(entrada);
  return db.transaction(() => {
    const turno = turnoAbierto(db);
    if (!turno) throw new Error('No hay un turno abierto');
    if (d.monto > turno.esperado) throw new Error('Es más de lo que debe haber en el cajón; revisa la cantidad');
    db.prepare('insert into retiros (corte_id, monto, motivo) values (?, ?, ?)').run(turno.id, d.monto, d.motivo);
    return turnoAbierto(db)!;
  })();
}

/** Solo en el turno abierto: el corte de un turno cerrado ya no cambia. */
export function anularRetiro(db: Base, entrada: unknown): Corte {
  const id = z.number().int().parse(entrada);
  return db.transaction(() => {
    const { changes } = db
      .prepare("update retiros set anulado_en = datetime('now') where id = ? and corte_id = ? and anulado_en is null")
      .run(id, turnoDe(db).id);
    if (!changes) throw new Error('Ese retiro ya no se puede anular');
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
