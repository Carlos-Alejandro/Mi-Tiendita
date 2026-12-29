/** Para comparar sin que importen mayúsculas ni acentos: "Jitomáte" y "jitomate" */
export const sinAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
