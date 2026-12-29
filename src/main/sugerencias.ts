export type Sugerencia = { nombre: string; marca: string | null };

/**
 * Consulta a la vez Open Food Facts (comida), Open Products Facts (limpieza y hogar) y Open Beauty Facts (higiene):
 * product_type=all redirige a la base que tenga el código.
 * Solo envía el código de barras. Si no hay internet, tarda más de 3 s o no lo encuentra, devuelve null.
 */
export async function sugerir(codigo: string, pedir: typeof fetch = fetch): Promise<Sugerencia | null> {
  if (!/^\d{8,14}$/.test(codigo)) return null;
  try {
    const r = await pedir(
      `https://world.openfoodfacts.org/api/v2/product/${codigo}.json?product_type=all&fields=product_name,product_name_es,brands`,
      { headers: { 'User-Agent': 'TiendaPOS/0.1' }, signal: AbortSignal.timeout(3000) },
    );
    if (!r.ok) return null;
    const { product } = (await r.json()) as { product?: Record<string, unknown> };
    const texto = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
    const nombre = texto(product?.['product_name_es']) || texto(product?.['product_name']);
    if (!nombre) return null;
    return { nombre, marca: texto(product?.['brands']).split(',')[0]?.trim() || null };
  } catch {
    return null;
  }
}
