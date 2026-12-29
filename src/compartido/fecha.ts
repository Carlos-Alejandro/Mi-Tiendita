const formato = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

/** SQLite guarda "2026-12-29 19:30:00" en UTC; se muestra en la hora de esta PC. */
export const fechaLocal = (utc: string) => formato.format(new Date(utc.replace(' ', 'T') + 'Z'));
