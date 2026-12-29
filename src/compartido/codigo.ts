/** Cantidades y pagos no llegan a 8 dígitos: si aparecen en otro campo, es un escaneo. */
export const pareceCodigo = (t: string) => /^\d{8,14}$/.test(t.trim());

// UPC-A (12 dígitos) y EAN-13 con cero al inicio son el mismo código
export function normalizar(crudo: string): string {
  const c = crudo.trim();
  return /^\d{12}$/.test(c) ? '0' + c : c;
}
