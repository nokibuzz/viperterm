import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { ViperApi } from '../shared/types.js';

/** The only bridge between the page and Node: named calls, no raw ipcRenderer. */
const listen =
  <A extends unknown[]>(channel: string) =>
  (cb: (...args: A) => void) => {
    const fn = (_e: IpcRendererEvent, ...args: unknown[]) => cb(...(args as A));
    ipcRenderer.on(channel, fn);
    return () => ipcRenderer.removeListener(channel, fn);
  };

const api: ViperApi & { inboxLog(): Promise<unknown[]>; smokeResult(r: unknown): void; smoke: boolean; smokeInbox: boolean } = {
  platform: process.platform,
  home: process.env.HOME ?? '',
  smoke: process.env.VIPERTERM_SMOKE !== undefined,
  smokeInbox: !!process.env.VIPERTERM_SMOKE_INBOX,
  settings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  openSettingsFile: () => ipcRenderer.send('settings:open'),
  onSettings: listen('settings'),

  ptyCreate: (req) => ipcRenderer.invoke('pty:create', req),
  ptyWrite: (id, data) => ipcRenderer.send('pty:write', id, data),
  ptyResize: (id, cols, rows) => ipcRenderer.send('pty:resize', id, cols, rows),
  ptyKill: (id) => ipcRenderer.send('pty:kill', id),
  onPtyData: listen('pty:data'),
  onPtyExit: listen('pty:exit'),
  onPtyForeground: listen('pty:foreground'),

  loadSession: () => ipcRenderer.invoke('session:load'),
  saveSession: (s) => ipcRenderer.send('session:save', s),
  history: () => ipcRenderer.invoke('history:list'),
  addHistory: (cmd) => ipcRenderer.send('history:add', cmd),

  notify: (title, body, paneId) => ipcRenderer.send('notify', title, body, paneId),
  onFocusPane: listen('focus-pane'),
  setBadge: (count) => ipcRenderer.send('badge', count),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  onMenu: listen('menu'),

  inboxStatus: () => ipcRenderer.invoke('inbox:status'),
  inboxCommand: () => ipcRenderer.invoke('inbox:command'),
  inboxLog: () => ipcRenderer.invoke('inbox:log'),
  inboxRestart: () => ipcRenderer.send('inbox:restart'),
  onInboxEvent: listen('inbox:event'),
  onInboxStatus: listen('inbox:status'),

  browserShow: (b) => ipcRenderer.send('browser:show', b),
  browserHide: () => ipcRenderer.send('browser:hide'),
  browserNavigate: (url) => ipcRenderer.send('browser:navigate', url),
  browserBack: () => ipcRenderer.send('browser:back'),
  browserForward: () => ipcRenderer.send('browser:forward'),
  browserReload: () => ipcRenderer.send('browser:reload'),
  browserOpenExternal: () => ipcRenderer.send('browser:external'),
  onBrowserState: listen('browser:state'),

  smokeResult: (r) => ipcRenderer.send('smoke:result', r),
};

contextBridge.exposeInMainWorld('viper', api);
