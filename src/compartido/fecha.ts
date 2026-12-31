const formato = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
const formatoHora = new Intl.DateTimeFormat('es-MX', { timeStyle: 'short' });
const formatoDia = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
const formatoDiaYAnio = new Intl.DateTimeFormat('es-MX', { dateStyle: 'full' });

const aFecha = (utc: string) => new Date(utc.replace(' ', 'T') + 'Z');

/** SQLite guarda "2026-12-29 19:30:00" en UTC; se muestra en la hora de esta PC. */
export const fechaLocal = (utc: string) => formato.format(aFecha(utc));
export const horaLocal = (utc: string) => formatoHora.format(aFecha(utc));

/** "Hoy, jueves 31 de diciembre"; el año solo aparece si no es el actual */
export function diaLocal(utc: string, hoy = new Date()): string {
  const fecha = aFecha(utc);
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  const dia = (fecha.getFullYear() === hoy.getFullYear() ? formatoDia : formatoDiaYAnio).format(fecha).replace(',', '');
  if (fecha.toDateString() === hoy.toDateString()) return `Hoy, ${dia}`;
  if (fecha.toDateString() === ayer.toDateString()) return `Ayer, ${dia}`;
  return dia.charAt(0).toUpperCase() + dia.slice(1);
}
