import type { SmokeApi, ViperApi } from '../shared/types.js';

type Api = ViperApi & SmokeApi;
declare global {
  interface Window {
    viper: Api;
  }
}
export const api: Api = window.viper;
