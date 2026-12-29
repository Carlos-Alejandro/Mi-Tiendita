import Database from 'better-sqlite3';
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ID_APP, type Base } from './base.ts';
import { MIGRACIONES } from './esquema.ts';

const PATRON = /^tiendita-(\d{4}-\d{2}-\d{2})-\d{6}\.db$/;

function sello(fecha: Date) {
  const n = (v: number) => String(v).padStart(2, '0');
  const dia = `${fecha.getFullYear()}-${n(fecha.getMonth() + 1)}-${n(fecha.getDate())}`;
  return { dia, hora: n(fecha.getHours()) + n(fecha.getMinutes()) + n(fecha.getSeconds()) };
}

export function ultimoRespaldo(carpeta: string): { archivo: string; fecha: string } | null {
  if (!existsSync(carpeta)) return null;
  const archivo = readdirSync(carpeta).filter((a) => PATRON.test(a)).sort().at(-1);
  return archivo ? { archivo, fecha: statSync(join(carpeta, archivo)).mtime.toISOString() } : null;
}

export function faltaRespaldoDeHoy(carpeta: string, ahora = new Date()): boolean {
  const ultimo = ultimoRespaldo(carpeta);
  return PATRON.exec(ultimo?.archivo ?? '')?.[1] !== sello(ahora).dia;
}

/** Copia la base y comprueba la copia antes de darle su nombre final. Nunca reemplaza un respaldo anterior. */
export async function respaldar(db: Base, carpeta: string, ahora = new Date()): Promise<string> {
  if (!existsSync(carpeta)) throw new Error(`No se encuentra la carpeta de respaldo: ${carpeta}`);
  const { dia, hora } = sello(ahora);
  const destino = join(carpeta, `tiendita-${dia}-${hora}.db`);
  if (existsSync(destino)) return destino;
  const temporal = destino + '.tmp';
  try {
    await db.backup(temporal);
    comprobar(temporal);
    renameSync(temporal, destino);
  } finally {
    limpiar(temporal);
  }
  return destino;
}

const limpiar = (ruta: string) => {
  for (const sufijo of ['', '-wal', '-shm']) rmSync(ruta + sufijo, { force: true });
};

function comprobar(ruta: string) {
  let copia: Base | undefined;
  try {
    copia = new Database(ruta, { fileMustExist: true });
    const leer = (p: string) => copia!.pragma(p, { simple: true });
    if (leer('application_id') !== ID_APP) throw new Error('El archivo no es un respaldo de esta app');
    if ((leer('user_version') as number) > MIGRACIONES.length) {
      throw new Error('El respaldo es de una versión más nueva de la app');
    }
    if (leer('integrity_check') !== 'ok') throw new Error('El respaldo está dañado');
  } catch (error) {
    if (error instanceof Database.SqliteError) throw new Error('El archivo no es un respaldo válido');
    throw error;
  } finally {
    copia?.close();
  }
}

/**
 * Deja `origen` listo junto a la base y guarda antes una copia de la actual.
 * No toca la base abierta: eso lo hace `reemplazar`, ya con la base cerrada.
 */
export async function prepararRestauracion(db: Base, rutaBase: string, origen: string, carpetaPrevias: string) {
  const entrante = rutaBase + '.entrante';
  limpiar(entrante);
  try {
    // Se revisa una copia para no escribir nada en la USB ni en el respaldo original
    copyFileSync(origen, entrante);
    comprobar(entrante);
    mkdirSync(carpetaPrevias, { recursive: true });
    await respaldar(db, carpetaPrevias);
  } catch (error) {
    limpiar(entrante);
    throw error;
  }
  return entrante;
}

export function reemplazar(rutaBase: string, entrante: string) {
  for (const sufijo of ['-wal', '-shm']) rmSync(rutaBase + sufijo, { force: true });
  renameSync(entrante, rutaBase);
}
