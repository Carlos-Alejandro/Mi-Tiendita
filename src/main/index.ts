import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { join } from 'node:path';
import { abrirBase } from './base';

function crearVentana() {
  const ventana = new BrowserWindow({
    width: 1100,
    height: 720,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // electron-vite define esta variable solo en desarrollo
  const urlDesarrollo = process.env['ELECTRON_RENDERER_URL'];
  if (urlDesarrollo) void ventana.loadURL(urlDesarrollo);
  else void ventana.loadFile(join(import.meta.dirname, '../renderer/index.html'));
}

async function iniciar() {
  await app.whenReady();
  const base = abrirBase(join(app.getPath('userData'), 'tiendita.db'));
  app.on('will-quit', () => base.cerrar());

  ipcMain.handle('base:estado', () => base.estado());
  crearVentana();
}

app.on('window-all-closed', () => app.quit());

// Una sola copia abierta: dos ventanas no deben usar la misma base a la vez
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [ventana] = BrowserWindow.getAllWindows();
    if (ventana?.isMinimized()) ventana.restore();
    ventana?.focus();
  });
  iniciar().catch((error: unknown) => {
    dialog.showErrorBox('No se pudo abrir Mi Tiendita', String(error));
    app.quit();
  });
}
