import Database from 'better-sqlite3';
import type { EstadoBase } from '../compartido/api';

// Marca que SQLite guarda dentro del archivo para reconocer que es de esta app ("TIEN" en ASCII)
const ID_APP = 0x5449454e;

export function abrirBase(ruta: string) {
  const db = new Database(ruta);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');

  const yaExistia = db.pragma('application_id', { simple: true }) === ID_APP;
  if (!yaExistia) db.pragma(`application_id = ${ID_APP}`);

  const estado = (): EstadoBase => ({
    versionSqlite: db.prepare('select sqlite_version()').pluck().get() as string,
    ruta,
    yaExistia,
  });

  return { estado, cerrar: () => db.close() };
}
