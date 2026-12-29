import Database from 'better-sqlite3';
import { MIGRACIONES } from './esquema.ts';

export type Base = Database.Database;

// Marca que SQLite guarda dentro del archivo para reconocer que es de esta app ("TIEN" en ASCII)
export const ID_APP = 0x5449454e;

export function abrirBase(ruta: string): Base {
  const db = new Database(ruta);
  try {
    db.pragma('foreign_keys = ON');
    db.pragma('journal_mode = WAL');
    migrar(db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function migrar(db: Base) {
  const version = db.pragma('user_version', { simple: true }) as number;
  if (version > MIGRACIONES.length) {
    throw new Error('La base es de una versión más nueva de la app. Actualiza la app para abrirla.');
  }
  // Todo o nada: si una migración falla, la base queda como estaba
  db.transaction(() => {
    for (const sql of MIGRACIONES.slice(version)) db.exec(sql);
    db.pragma(`application_id = ${ID_APP}`);
    db.pragma(`user_version = ${MIGRACIONES.length}`);
  })();
}
