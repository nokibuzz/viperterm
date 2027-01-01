import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { SmokeApi, ViperApi } from '../shared/types.js';

/** The only bridge between the page and Node: named calls, no raw ipcRenderer. */
const listen =
  <A extends unknown[]>(channel: string) =>
  (cb: (...args: A) => void) => {
    const fn = (_e: IpcRendererEvent, ...args: unknown[]) => cb(...(args as A));
    ipcRenderer.on(channel, fn);
    return () => ipcRenderer.removeListener(channel, fn);
  };

const api: ViperApi & SmokeApi = {
  platform: process.platform,
  home: process.env.HOME ?? '',
  smoke: process.env.VIPERTERM_SMOKE !== undefined,
  smokeInbox: !!process.env.VIPERTERM_SMOKE_INBOX,
  smokeDemo: !!process.env.VIPERTERM_DEMO,
  smokeDemoKind: process.env.VIPERTERM_DEMO ?? '',
  settings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  openSettingsFile: () => ipcRenderer.send('settings:open'),
  onSettings: listen('settings'),

  ptyCreate: (req) => ipcRenderer.invoke('pty:create', req),
  gitInfo: (cwd) => ipcRenderer.invoke('git:info', cwd),
  welcome: () => ipcRenderer.invoke('welcome:get'),
  welcomeSeen: () => ipcRenderer.send('welcome:seen'),
  updateState: () => ipcRenderer.invoke('update:state'),
  updateCheck: () => ipcRenderer.invoke('update:check'),
  updateDownload: () => ipcRenderer.invoke('update:download'),
  updateInstall: () => ipcRenderer.send('update:install'),
  onUpdate: listen('update'),
  about: () => ipcRenderer.invoke('about'),
  agentsInstalled: () => ipcRenderer.invoke('agents:installed'),
  skillsMissing: (packs) => ipcRenderer.invoke('skills:missing', packs),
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
  findFiles: (cwd, paths) => ipcRenderer.invoke('files:find', cwd, paths),
  openFile: (path, at) => ipcRenderer.send('files:open', path, at),
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  previewPicture: (path) => ipcRenderer.invoke('files:preview', path),
  systemStats: () => ipcRenderer.invoke('system:stats'),
  onMenu: listen('menu'),

  inboxStatus: () => ipcRenderer.invoke('inbox:status'),
  inboxCommand: () => ipcRenderer.invoke('inbox:command'),
  inboxLog: () => ipcRenderer.invoke('inbox:log'),
  inboxRestart: () => ipcRenderer.send('inbox:restart'),
  inboxFind: () => ipcRenderer.invoke('inbox:find'),
  profileOpen: () => ipcRenderer.invoke('profile:open'),
  profileSave: (name, text) => ipcRenderer.invoke('profile:save', name, text),
  profileInboxFile: (p) => ipcRenderer.invoke('profile:inboxFile', p),
  onInboxEvent: listen('inbox:event'),
  onInboxStatus: listen('inbox:status'),
  inboxTask: (op, id, input) => ipcRenderer.invoke('inbox:task', op, id, input),
  inboxFocus: (minutes) => ipcRenderer.send('inbox:focus', minutes),
  focusMusic: (cmd, arg) => ipcRenderer.send('focus:music', cmd, arg),
  focusChooseMusic: () => ipcRenderer.invoke('focus:choose-music'),
  focusRemoveMusic: () => ipcRenderer.send('focus:remove-music'),
  onFocusMusic: listen('focus:music'),
  browsersInstalled: () => ipcRenderer.invoke('browsers:installed'),
  browserSignIn: () => ipcRenderer.invoke('browser:signin'),
  shellAssistInfo: () => ipcRenderer.invoke('shell:assist'),

  browserShow: (b) => ipcRenderer.send('browser:show', b),
  browserHide: () => ipcRenderer.send('browser:hide'),
  browserNavigate: (url) => ipcRenderer.send('browser:navigate', url),
  browserBack: () => ipcRenderer.send('browser:back'),
  browserForward: () => ipcRenderer.send('browser:forward'),
  browserReload: () => ipcRenderer.send('browser:reload'),
  browserOpenExternal: () => ipcRenderer.send('browser:external'),
  onBrowserState: listen('browser:state'),

  smokeResult: (r) => ipcRenderer.send('smoke:result', r),
  smokeShot: (name) => ipcRenderer.invoke('smoke:shot', name),
  smokeBrowser: () => ipcRenderer.invoke('smoke:browser'),
  smokeServer: () => ipcRenderer.invoke('smoke:server'),
  smokeKey: (keyCode, modifiers) => ipcRenderer.invoke('smoke:key', keyCode, modifiers),
  smokeOpened: () => ipcRenderer.invoke('smoke:opened'),
};

contextBridge.exposeInMainWorld('viper', api);
