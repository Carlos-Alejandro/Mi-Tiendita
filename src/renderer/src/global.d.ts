import type { Api } from '../../compartido/api';

declare global {
  interface Window {
    api: Api;
  }
}
