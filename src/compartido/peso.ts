/** Kilos que resultan de lo escrito en la unidad elegida; NaN si no es un número */
export function aKilos(texto: string, enGramos: boolean): number {
  const t = texto.trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return Number((Number(t) / (enGramos ? 1000 : 1)).toFixed(3));
}

/**
 * Un peso raro para una venta de mostrador suele ser la unidad equivocada: 300 kilos o 2 gramos.
 * No se impide, porque un costal completo sí puede venderse.
 */
export const unidadDudosa = (kilos: number, enGramos: boolean) => (enGramos ? kilos < 0.01 : kilos >= 20);

/** Al cambiar de unidad se corrige la que estaba mal (300 kg pasa a 300 g); si el peso ya era lógico, se convierte (0.3 kg a 300 g). */
export function cambiarUnidad(texto: string, aGramos: boolean): number {
  const mismoNumero = aKilos(texto, aGramos);
  return unidadDudosa(mismoNumero, aGramos) ? aKilos(texto, !aGramos) : mismoNumero;
}
