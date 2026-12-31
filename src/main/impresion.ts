import { BrowserWindow } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Venta } from '../compartido/caja.ts';
import { ConfigTicket } from '../compartido/impresion.ts';
import { htmlTicket } from './ticket.ts';

const MICRAS_POR_PIXEL = 25400 / 96;

// La impresora depende de esta PC, por eso va en un archivo aparte y no dentro de la base
const ruta = (carpetaDatos: string) => join(carpetaDatos, 'ticket.json');

export function leerConfig(carpetaDatos: string): ConfigTicket | null {
  if (!existsSync(ruta(carpetaDatos))) return null;
  try {
    return ConfigTicket.parse(JSON.parse(readFileSync(ruta(carpetaDatos), 'utf8')));
  } catch {
    return null;
  }
}

export function guardarConfig(carpetaDatos: string, entrada: unknown) {
  writeFileSync(ruta(carpetaDatos), JSON.stringify(ConfigTicket.parse(entrada)));
}

export async function impresoras(ventana: BrowserWindow): Promise<string[]> {
  return (await ventana.webContents.getPrintersAsync()).map((i) => i.name);
}

export async function imprimir(ventana: BrowserWindow, config: ConfigTicket | null, venta: Venta, recibido?: number) {
  if (!config?.impresora) throw new Error('Falta configurar el ticket: el dueño lo hace en Ticket e impresora');
  if (venta.cancelada) throw new Error('Esta venta está cancelada');
  if (recibido !== undefined && recibido < venta.total) throw new Error('Lo recibido no alcanza para el total');
  if (!(await impresoras(ventana)).includes(config.impresora)) {
    throw new Error(`Windows no encuentra la impresora "${config.impresora}"`);
  }

  const hoja = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
  try {
    await hoja.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(htmlTicket(venta, config, recibido)));
    // El papel es continuo: la hoja mide lo que mida el ticket
    const alto = (await hoja.webContents.executeJavaScript('document.body.offsetHeight')) as number;
    await new Promise<void>((listo, fallo) =>
      hoja.webContents.print(
        {
          silent: true,
          deviceName: config.impresora,
          margins: { marginType: 'none' },
          pageSize: { width: config.ancho * 1000, height: Math.ceil((alto + 1) * MICRAS_POR_PIXEL) },
        },
        (bien, motivo) => (bien ? listo() : fallo(new Error(`No se pudo imprimir: ${motivo}`))),
      ),
    );
  } finally {
    hoja.destroy();
  }
}
