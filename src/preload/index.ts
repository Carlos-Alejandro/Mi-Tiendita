import { contextBridge, ipcRenderer } from 'electron';
import type { Api } from '../compartido/api';

const api: Api = {
  base: { estado: () => ipcRenderer.invoke('base:estado') },
};

contextBridge.exposeInMainWorld('api', api);
