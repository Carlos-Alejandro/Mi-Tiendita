import type { Venta } from '../compartido/caja.ts';
import { formatoPesos } from '../compartido/dinero.ts';
import { fechaLocal } from '../compartido/fecha.ts';
import type { ConfigTicket } from '../compartido/impresion.ts';

const ENTIDADES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapar = (t: string) => t.replace(/[&<>"]/g, (c) => ENTIDADES[c]!);

const fila = (nombre: string, valor: string, clase = '') => `<div class="fila ${clase}"><span>${nombre}</span><span>${valor}</span></div>`;

export function htmlTicket(venta: Venta, { tienda, ancho }: Omit<ConfigTicket, 'impresora'>, recibido?: number): string {
  const articulos = venta.articulos
    .map((a) => `<p>${escapar(a.nombre)}</p>${fila(`${a.cantidad} × ${escapar(a.presentacion)}`, formatoPesos(a.importe))}`)
    .join('');
  const pago =
    recibido === undefined
      ? ''
      : fila('Recibido', formatoPesos(recibido)) + fila('Cambio', formatoPesos(recibido - venta.total));

  // Estas impresoras dejan unos 5 mm sin imprimir a cada lado del papel
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>Ticket</title><style>
@page { margin: 0 }
* { box-sizing: border-box; margin: 0 }
body { width: ${ancho - 10}mm; margin: 0 auto; padding: 2mm 0 6mm; font: 12px/1.35 'Segoe UI', sans-serif; color: #000; overflow-wrap: anywhere }
h1 { font-size: 16px; text-align: center }
hr { margin: 2mm 0; border: 0; border-top: 1px dashed #000 }
.fila { display: flex; justify-content: space-between; gap: 3mm }
.fila span:last-child { flex: none }
.total { font-size: 16px; font-weight: 700 }
</style><body><h1>${escapar(tienda)}</h1>
<p>${fechaLocal(venta.creadaEn)}</p><p>Cobró: ${escapar(venta.cajero)}</p><hr>${articulos}<hr>
${fila('Total', formatoPesos(venta.total), 'total')}${fila('Pago', venta.metodoPago)}${pago}</body></html>`;
}
