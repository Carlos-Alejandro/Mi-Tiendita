const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

export const formatoPesos = (centavos: number) => pesos.format(centavos / 100);

/** Convierte lo que se escribe en pesos ("19.50") a centavos (1950); null si no es un importe válido. */
export function aCentavos(texto: string, decimales = 2): number | null {
  const t = texto.trim().replace(/^\$\s*/, '');
  if (!new RegExp(`^(\\d+(\\.\\d{0,${decimales}})?|\\.\\d{1,${decimales}})$`).test(t)) return null;
  // Se redondea en la última cifra permitida para no arrastrar errores binarios (19.99 * 100)
  const escala = 10 ** (decimales - 2);
  return Math.round(Number(t) * 100 * escala) / escala;
}

export const aTextoPesos = (centavos: number, decimales = 2) => {
  const t = (centavos / 100).toFixed(decimales);
  // El costo admite 4 decimales, pero solo se muestran si hacen falta
  return decimales > 2 ? t.replace(/0{1,2}$/, '') : t;
};
