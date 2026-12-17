import type { SmokeApi, ViperApi } from '../shared/types.js';

type Api = ViperApi & SmokeApi;
declare global {
  interface Window {
    viper: Api;
  }
}
// Outside Electron (unit tests) there is no bridge; nothing calls it there.
export const api: Api = typeof window === 'undefined' ? ({} as Api) : window.viper;
