/** Kilos por renglón: un costal completo. Nadie se lleva más de un producto pesado en una tienda pequeña. */
export const MAXIMO_KILOS = 50;
export const pesaDemasiado = (nombre: string) => `"${nombre}" pasa de ${MAXIMO_KILOS} kilos: revisa el peso`;

/** Kilos que resultan de lo escrito en la unidad elegida; NaN si no es un número */
export function aKilos(texto: string, enGramos: boolean): number {
  const t = texto.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return Number((Number(t) / (enGramos ? 1000 : 1)).toFixed(3));
}

/** Con más del tope en kilos solo pudo querer decir gramos: 300 son 300 g */
export const sonGramos = (texto: string, enGramos: boolean) => !enGramos && aKilos(texto, false) > MAXIMO_KILOS;

/** Pesos posibles pero raros en un mostrador, como 25 kilos o 2 gramos: conviene preguntar */
export const unidadDudosa = (kilos: number, enGramos: boolean) => (enGramos ? kilos < 0.01 : kilos >= 20);

/** Al cambiar de unidad se corrige la que estaba mal (300 kg pasa a 300 g); si el peso ya era lógico, se convierte (0.3 kg a 300 g). */
export function cambiarUnidad(texto: string, aGramos: boolean): number {
  const mismoNumero = aKilos(texto, aGramos);
  return unidadDudosa(mismoNumero, aGramos) ? aKilos(texto, !aGramos) : mismoNumero;
}
