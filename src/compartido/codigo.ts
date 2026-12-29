// UPC-A (12 dígitos) y EAN-13 con cero al inicio son el mismo código
export function normalizar(crudo: string): string {
  const c = crudo.trim();
  return /^\d{12}$/.test(c) ? '0' + c : c;
}
