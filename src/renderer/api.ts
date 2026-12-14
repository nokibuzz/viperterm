import type { ViperApi } from '../shared/types.js';
import type { InboxEvent } from '../shared/types.js';

type Api = ViperApi & { inboxLog(): Promise<InboxEvent[]>; smokeResult(r: unknown): void; smoke: boolean; smokeInbox: boolean };
declare global {
  interface Window {
    viper: Api;
  }
}
export const api: Api = window.viper;
