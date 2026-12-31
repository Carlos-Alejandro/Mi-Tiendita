import { dialog, type BrowserWindow, type OpenDialogOptions } from 'electron';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EstadoRespaldo } from '../compartido/api.ts';
import { abrirBase, type Base } from './base.ts';
import { faltaRespaldoDeHoy, prepararRestauracion, reemplazar, respaldar, ultimoRespaldo } from './respaldo.ts';

type Opciones = {
  carpetaDatos: string;
  rutaBase: string;
  base: () => Base;
  cambiarBase: (b: Base) => void;
  ventana: () => BrowserWindow;
};

export function crearServicioRespaldo({ carpetaDatos, rutaBase, base, cambiarBase, ventana }: Opciones) {
  // La carpeta depende de esta PC, por eso va en un archivo aparte y no dentro de la base
  const rutaConfig = join(carpetaDatos, 'respaldo.json');
  let error: string | null = null;

  function carpeta(): string | null {
    if (!existsSync(rutaConfig)) return null;
    try {
      const c = (JSON.parse(readFileSync(rutaConfig, 'utf8')) as { carpeta?: unknown }).carpeta;
      return typeof c === 'string' ? c : null;
    } catch {
      return null;
    }
  }

  function estado(): EstadoRespaldo {
    const c = carpeta();
    try {
      return { carpeta: c, ultimo: c ? ultimoRespaldo(c) : null, error };
    } catch (e) {
      return { carpeta: c, ultimo: null, error: mensaje(e) };
    }
  }

  async function intentar(c: string) {
    try {
      await respaldar(base(), c);
      error = null;
    } catch (e) {
      error = mensaje(e);
    }
  }

  async function diario() {
    const c = carpeta();
    // Una base sin productos no se respalda sola: podría ser una recién creada tras perder la anterior
    if (!c || !base().prepare('select 1 from productos limit 1').get()) return;
    try {
      if (!faltaRespaldoDeHoy(c)) return;
    } catch (e) {
      error = mensaje(e);
      return;
    }
    await intentar(c);
  }

  async function elegirCarpeta() {
    const elegida = await elegir({
      title: 'Carpeta para los respaldos',
      buttonLabel: 'Usar esta carpeta',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (elegida) {
      writeFileSync(rutaConfig, JSON.stringify({ carpeta: elegida }));
      error = null;
      await diario();
    }
    return estado();
  }

  async function ahora() {
    const c = carpeta();
    if (!c) throw new Error('Primero elige la carpeta de respaldo');
    const { ultimo } = estado();
    const { response } = await dialog.showMessageBox(ventana(), {
      type: 'question',
      message: '¿Crear una copia nueva?',
      detail: ultimo
        ? `La última es del ${fechaLarga.format(new Date(ultimo.fecha))}. Las copias anteriores no se borran.`
        : `Será la primera en ${c}`,
      buttons: ['Cancelar', 'Crear copia'],
      defaultId: 1,
      cancelId: 0,
      noLink: true,
    });
    if (response !== 1) return estado();
    await intentar(c);
    return estado();
  }

  async function restaurar() {
    const origen = await elegir({
      title: 'Elige el respaldo que quieres restaurar',
      buttonLabel: 'Elegir respaldo',
      defaultPath: carpeta() ?? undefined,
      filters: [{ name: 'Respaldo de Mi Tiendita', extensions: ['db'] }],
      properties: ['openFile'],
    });
    if (!origen) return false;

    const { response } = await dialog.showMessageBox(ventana(), {
      type: 'warning',
      message: '¿Reemplazar los datos actuales por los de este respaldo?',
      detail: `${origen}\n\nLo registrado después de ese respaldo dejará de verse. Antes se guarda una copia de los datos actuales en:\n${carpetaPrevias}`,
      buttons: ['Cancelar', 'Restaurar'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (response !== 1) return false;

    const entrante = await prepararRestauracion(base(), rutaBase, origen, carpetaPrevias);
    base().close();
    try {
      reemplazar(rutaBase, entrante);
    } finally {
      // Si el reemplazo falla, se vuelve a abrir la base que ya estaba
      cambiarBase(abrirBase(rutaBase));
    }
    return true;
  }

  /** Los productos no se borran: restaurar esta copia es la forma de deshacer una importación. Devuelve su ruta. */
  async function antesDeImportar(): Promise<string> {
    const c = carpeta();
    if (c && existsSync(c)) return respaldar(base(), c);
    const propia = join(carpetaDatos, 'antes-de-importar');
    mkdirSync(propia, { recursive: true });
    return respaldar(base(), propia);
  }

  const carpetaPrevias = join(carpetaDatos, 'antes-de-restaurar');

  async function elegir(opciones: OpenDialogOptions) {
    const r = await dialog.showOpenDialog(ventana(), opciones);
    return r.canceled ? null : (r.filePaths[0] ?? null);
  }

  return { estado, diario, elegirCarpeta, ahora, restaurar, antesDeImportar };
}

const fechaLarga = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short' });

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));
