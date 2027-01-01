import { openFile, previewPicture, resolvePath } from './files.js';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, Notification, session, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, watch, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { dedupeNewestFirst, parseHistory } from '../shared/osc.js';
import { AGENT_LAUNCHERS, isSkillPack, skillPackName } from '../shared/tabs.js';
import { hostMatches } from '../shared/links.js';
import type { Bounds, GitInfo, InboxEvent, InboxStatus, InstalledBrowser, PtyCreate, SavedSession, Settings, TaskInput, TaskOp } from '../shared/types.js';
import { MUSIC_EXTENSIONS } from '../shared/types.js';
import { RELEASE_FEED } from '../shared/update.js';
import { welcomeFor, type AppState, type Welcome } from '../shared/welcome.js';
import { SideBrowser } from './browser.js';
import { adoptTrack, FocusPlayer, trackTitle } from './focus.js';
import { installSignIn } from './signin.js';
import { loginEnv, userShell } from './env.js';
import { InboxProcess } from './inbox.js';
import { buildMenu } from './menu.js';
import { findProject } from './project.js';
import { PtyManager } from './pty.js';
import { mergeSettings, needsUpgrade, readSettings, writeSettings } from './settings.js';
import { assistEnv, installIntegration } from './shell.js';
import { startSmokeServer } from './smoke.js';
import { SystemMonitor } from './system.js';
import { Updater } from './updater.js';

app.setName('ViperTerm');
const SMOKE = process.env.VIPERTERM_SMOKE;
// A smoke run (CI or a local check) uses its own data folder and never touches the user's session.
if (SMOKE) app.setPath('userData', join(SMOKE, 'userData'));
// A smoke run records what it would open in the default browser instead of opening it.
const smokeOpened: string[] = [];
if (SMOKE) shell.openExternal = async (url: string) => void smokeOpened.push(url);

const dataDir = () => app.getPath('userData');
const settingsFile = () => join(dataDir(), 'settings.json');
const sessionFile = () => join(dataDir(), 'session.json');
const historyFile = () => join(dataDir(), 'history.json');
const stateFile = () => join(dataDir(), 'state.json');
const integrationDir = () => join(dataDir(), 'shell');

let settings: Settings;
const shellPath = () => userShell(settings.shell);
const env = () => loginEnv(shellPath());

// $BROWSER inside ViperTerm opens pages in the browser panel, unless you set your own BROWSER.
const extraEnv = (): Record<string, string> => ({
  // Claude Code only draws pictures in terminals it knows by name; this says ViperTerm can.
  ...(settings.images && !env().CLAUDE_CODE_FORCE_TERMINAL_IMAGES ? { CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' } : {}),
  ...(settings.browserEnv && settings.links === 'browser' && !env().BROWSER ? { BROWSER: join(integrationDir(), 'viperterm-open') } : {}),
  ...(settings.shellIntegration && assistEnv(settings.shellAssist) ? { VIPERTERM_ASSIST: assistEnv(settings.shellAssist) } : {}),
});
const ptys = new PtyManager({ shell: shellPath, integrationDir: integrationDir(), integration: () => settings.shellIntegration, env, extraEnv, version: app.getVersion() });
const browsers = new Map<number, SideBrowser>();
const windows = new Set<BrowserWindow>();
let restoreNext = true;
/** Windows that reopen the saved session: the first one, and the one opened from the Dock after all closed. */
const restoreFor = new Set<number>();

// Events seen so far, so a window opened later gets the current cards (bounded).
const inboxLog: InboxEvent[] = [];
const broadcast = (channel: string, ...args: unknown[]) => {
  for (const w of windows) if (!w.isDestroyed()) w.webContents.send(channel, ...args);
};

const inbox = new InboxProcess({
  shell: shellPath,
  env,
  command: () => settings.devInbox.command,
  enabled: () => settings.devInbox.enabled && (!SMOKE || !!process.env.VIPERTERM_SMOKE_INBOX),
  demo: () => !!settings.devInbox.demo,
  onEvent: (e: InboxEvent) => {
    inboxLog.push(e);
    if (inboxLog.length > 2000) inboxLog.splice(0, inboxLog.length - 2000);
    broadcast('inbox:event', e);
  },
  onStatus: (s: InboxStatus) => broadcast('inbox:status', s),
});

const system = new SystemMonitor();
const focusPlayer = new FocusPlayer((s) => broadcast('focus:music', s));
let signIn: ReturnType<typeof installSignIn> | undefined;

/** Browsers ViperTerm can open a page in (Applications folders only; nothing is launched to check). */
const KNOWN_BROWSERS = ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Arc', 'Firefox', 'Safari', 'Vivaldi', 'Opera', 'Chromium', 'Google Chrome Canary'];
function installedBrowsers(): InstalledBrowser[] {
  const dirs = ['/Applications', join(homedir(), 'Applications'), '/System/Applications', '/System/Volumes/Preboot/Cryptexes/App/System/Applications'];
  return KNOWN_BROWSERS.filter((n) => dirs.some((d) => existsSync(join(d, `${n}.app`)))).map((name) => ({ name }));
}

/**
 * Hosts that always open outside the panel: your settings, plus every imported team profile's. A company
 * host stays a company host whichever profile is active (a folder can pick another profile than yours).
 */
function externalHosts(): string[] {
  return [...settings.browser.external, ...settings.profiles.flatMap((p) => p.browser?.external ?? [])];
}

/**
 * Opens a page outside ViperTerm: in the browser you picked (Chrome, Edge…, where your company sign-in
 * works), else this Mac's default. `open -a` gets the app name and the URL as separate arguments.
 */
function openOutside(url: string): void {
  if (!/^(https?|mailto):/i.test(url)) return;
  const appName = settings.browser.app;
  if (!appName || SMOKE || !/^https?:/i.test(url) || !installedBrowsers().some((b) => b.name === appName)) return void shell.openExternal(url);
  execFile('open', ['-a', appName, url], (err) => {
    if (err) void shell.openExternal(url);
  });
}

/** A one-second 440 Hz tone as a WAV file, for the smoke run's focus music. */
function smokeTone(file: string): string {
  const rate = 8000;
  const data = Buffer.alloc(rate * 2);
  for (let i = 0; i < rate; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8000), i * 2);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  writeFileSync(file, Buffer.concat([head, data]));
  return file;
}

function createWindow(): BrowserWindow {
  const dark = settings.theme !== 'daylight';
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 520,
    minHeight: 320,
    title: 'ViperTerm',
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 12, y: 12 } } : { autoHideMenuBar: true }),
    backgroundColor: dark ? '#0d1210' : '#f7f8f5',
    show: false,
    webPreferences: { preload: join(__dirname, '../preload/preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  windows.add(win);
  if (restoreNext) restoreFor.add(win.webContents.id);
  restoreNext = false;
  browsers.set(win.webContents.id, new SideBrowser(win, { openOutside, external: (url) => hostMatches(url, externalHosts()) }));
  const wcId = win.webContents.id;
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.once('ready-to-show', () => {
    if (!SMOKE) win.show();
  });
  win.on('closed', () => {
    windows.delete(win);
    browsers.get(wcId)?.destroy();
    browsers.delete(wcId);
  });
  win.webContents.on('destroyed', () => {
    for (const id of ownedPtys(wcId)) ptys.kill(id);
  });
  void win.loadFile(join(__dirname, '../renderer/index.html'));
  return win;
}

const ptyOwners = new Map<string, number>();
const ownedPtys = (wcId: number) => [...ptyOwners].filter(([, w]) => w === wcId).map(([id]) => id);

function readJson<T>(file: string): T | undefined {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : undefined;
  } catch {
    return undefined;
  }
}

function shellHistory(): string[] {
  const files = [env().HISTFILE, join(homedir(), '.zsh_history'), join(homedir(), '.bash_history')].filter((f): f is string => !!f && existsSync(f));
  const out: string[] = [];
  for (const f of [...new Set(files)]) {
    try {
      // zsh may write "metafied" bytes for non-ASCII text; such lines only look odd in search.
      const text = readFileSync(f).toString('utf8');
      out.push(...parseHistory(text).slice(-5000));
    } catch {
      // unreadable history is fine
    }
  }
  return out;
}

let appHistory: string[] = [];
let historyTimer: NodeJS.Timeout | undefined;

let welcome: Welcome | undefined;
/** Decided once, before this run writes any file: is it the first start here, or the first one of a new version? */
function initWelcome(): void {
  const state = readJson<AppState>(stateFile());
  const used = [settingsFile(), sessionFile(), historyFile()].some((f) => existsSync(f));
  welcome = SMOKE ? { kind: 'tour' } : welcomeFor(state, used, app.getVersion());
  if (welcome?.kind === 'tour') writeState({ version: app.getVersion(), tour: 'pending' });
  else if (!welcome) writeState({ version: app.getVersion() });
}
function writeState(s: AppState): void {
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(stateFile(), JSON.stringify(s));
}

let updater: Updater;
function initUpdater(): void {
  updater = new Updater({
    version: app.getVersion(),
    feed: SMOKE ? `http://127.0.0.1:${smokePort}/release` : RELEASE_FEED,
    exe: app.getPath('exe'),
    packaged: app.isPackaged,
    fetch: (url, init) => net.fetch(url, init),
    changed: (s) => broadcast('update', s),
    quit: () => app.quit(),
  });
  if (SMOKE) return;
  const auto = () => {
    if (settings.checkUpdates) void updater.check(true);
  };
  setTimeout(auto, 5000);
  setInterval(auto, 6 * 3600_000);
}

function registerIpc(): void {
  const handle = <T extends unknown[], R>(ch: string, fn: (e: IpcMainInvokeEvent, ...a: T) => R) => ipcMain.handle(ch, (e, ...a) => fn(e, ...(a as T)));
  const on = <T extends unknown[]>(ch: string, fn: (e: IpcMainEvent, ...a: T) => void) => ipcMain.on(ch, (e, ...a) => fn(e, ...(a as T)));

  handle('settings:get', () => settings);
  handle('settings:save', (_e, patch: Partial<Settings>) => {
    const previousInbox = settings.devInbox;
    settings = mergeSettings(settings, patch);
    if (patch.browser) signIn?.refresh();
    ownWrite = Date.now();
    writeSettings(settingsFile(), settings);
    broadcast('settings', settings);
    syncInbox(previousInbox);
    return settings;
  });

  // Team profiles: read a file the user picks, or save one. Only JSON text crosses; the renderer checks it.
  handle('profile:open', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win!, { title: 'Import a team profile', filters: [{ name: 'ViperTerm profile', extensions: ['json'] }], properties: ['openFile'] });
    const file = r.filePaths[0];
    if (r.canceled || !file) return undefined;
    if (statSync(file).size > 2_000_000) return { file, text: '', error: 'File is larger than 2 MB: not a profile.' };
    return { file, text: readFileSync(file, 'utf8') };
  });
  handle('profile:save', async (e, name: string, text: string) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showSaveDialog(win!, { title: 'Export the team profile', defaultPath: join(app.getPath('documents'), `${name.replace(/[^\w.-]/g, '-')}.viperterm-profile.json`), filters: [{ name: 'ViperTerm profile', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return undefined;
    writeFileSync(r.filePath, text);
    return r.filePath;
  });

  // Team defaults for `dev-inbox wizard --profile`: hosts and boards only (profiles never carry tokens).
  handle('profile:inboxFile', (_e, p: { id: string; name: string; inbox: unknown }) => {
    if (!settings.devInbox.enabled) throw new Error('Dev Inbox is disabled');
    const dir = join(dataDir(), 'profiles');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = join(dir, `${String(p.id).replace(/[^\w.-]/g, '-')}.inbox.json`);
    writeFileSync(file, `${JSON.stringify({ name: p.name, inbox: p.inbox }, null, 2)}\n`, { mode: 0o600 });
    return file;
  });
  handle('inbox:find', () => inbox.find());
  on('settings:open', () => openSettings());

  handle('pty:create', (e, req: PtyCreate) => {
    const r = ptys.create(e.sender, req);
    if (r.ok) ptyOwners.set(req.id, e.sender.id);
    return r;
  });
  handle('git:info', async (_e, cwd: string): Promise<GitInfo> => {
    const git = await gitInfo(cwd);
    return { ...git, project: cwd ? await findProject(cwd, git.root, homedir()) : undefined };
  });
  handle('agents:installed', () => {
    const dirs = (env().PATH ?? '').split(':').filter(Boolean);
    return AGENT_LAUNCHERS.map((a) => a.bin).filter((bin) => dirs.some((d) => existsSync(join(d, bin))));
  });
  handle('skills:missing', (_e, packs: string[]) => {
    // A smoke run looks in its own folder, so the offer shows there.
    const home = SMOKE ? join(SMOKE, 'home') : env().HOME || homedir();
    return packs.filter(isSkillPack).filter((p) => !['.claude', '.agents'].some((d) => existsSync(join(home, d, 'skills', skillPackName(p), 'SKILL.md'))));
  });
  handle('welcome:get', () => {
    const w = welcome;
    welcome = undefined;
    return w;
  });
  on('welcome:seen', () => writeState({ version: app.getVersion() }));
  handle('update:state', () => updater.state);
  handle('update:check', () => updater.check());
  handle('update:download', () => updater.download());
  on('update:install', () => updater.install());
  handle('about', () => ({ version: app.getVersion(), arch: process.arch, rosetta: app.runningUnderARM64Translation, electron: process.versions.electron }));
  on('pty:write', (_e, id: string, data: string) => ptys.write(id, data));
  on('pty:resize', (_e, id: string, cols: number, rows: number) => ptys.resize(id, cols, rows));
  on('pty:kill', (_e, id: string) => {
    ptys.kill(id);
    ptyOwners.delete(id);
  });

  handle('session:load', (e) => {
    if (!restoreFor.has(e.sender.id) || !settings.restoreSession || SMOKE) return undefined;
    return readJson<SavedSession>(sessionFile());
  });
  on('session:save', (_e, s: SavedSession) => {
    if (SMOKE) return;
    mkdirSync(dataDir(), { recursive: true });
    writeFileSync(sessionFile(), JSON.stringify(s));
  });

  handle('history:list', () => dedupeNewestFirst([...shellHistory(), ...appHistory], 3000));
  on('history:add', (_e, cmd: string) => {
    if (!cmd || cmd.length > 2000) return;
    appHistory.push(cmd);
    if (appHistory.length > 1000) appHistory = appHistory.slice(-1000);
    clearTimeout(historyTimer);
    historyTimer = setTimeout(() => {
      if (!SMOKE) writeFileSync(historyFile(), JSON.stringify(appHistory));
    }, 1000);
  });

  on('notify', (e, title: string, body: string, paneId?: string) => {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, silent: false });
    const sender = e.sender;
    n.on('click', () => {
      const win = BrowserWindow.fromWebContents(sender);
      if (!win) return;
      win.show();
      win.focus();
      if (paneId) sender.send('focus-pane', paneId);
    });
    n.show();
  });
  handle('files:find', (_e, cwd: string | undefined, paths: string[]) => (Array.isArray(paths) ? paths.slice(0, 40).map((p) => resolvePath(cwd, String(p), env().HOME) ?? null) : []));
  on('files:open', (_e, path: string, at: { line?: number; column?: number; reveal?: boolean } = {}) => {
    const file = resolvePath(undefined, String(path), env().HOME);
    if (!file) return;
    void openFile(file, at, {
      editor: settings.editor,
      env: env(),
      openPath: async (p) => (SMOKE ? (smokeOpened.push(`file:${p}`), '') : shell.openPath(p)),
      reveal: (p) => (SMOKE ? void smokeOpened.push(`shown:${p}`) : shell.showItemInFolder(p)),
    }).catch(() => {});
  });
  handle('files:preview', (_e, path: string) =>
    previewPicture(resolvePath(undefined, String(path), env().HOME) ?? String(path), async (p) => {
      const image = await nativeImage.createThumbnailFromPath(p, { width: 2400, height: 2400 });
      if (image.isEmpty()) throw new Error('empty');
      return image.toDataURL();
    }),
  );
  handle('system:stats', () => system.read());
  on('badge', (_e, count: number) => void (app.dock ? app.dock.setBadge(count > 0 ? String(count) : '') : app.setBadgeCount(count)));
  on('open-external', (_e, url: string) => openOutside(url));
  handle('browsers:installed', () => installedBrowsers());
  handle('browser:signin', () => signIn?.status());
  handle('shell:assist', () => {
    const path = (env().PATH ?? '').split(':').filter(Boolean);
    const has = (cmd: string) => path.some((d) => existsSync(join(d, cmd)));
    return { shell: basename(shellPath()), fzf: has('fzf'), zoxide: has('zoxide') };
  });

  // Your own tasks: fixed arguments, the form's fields as JSON on stdin (never in the command line).
  handle('inbox:task', async (_e, op: TaskOp, id?: string, input?: TaskInput) => {
    if (id !== undefined && !/^[0-9a-f]{3,16}$/i.test(String(id))) return { ok: false, error: 'bad task id' };
    const args: Record<TaskOp, string[]> = {
      add: ['task', 'add', '--stdin', '--json'],
      edit: ['task', 'edit', String(id), '--stdin', '--json'],
      done: ['task', 'done', String(id), '--json'],
      undo: ['task', 'done', String(id), '--undo', '--json'],
      rm: ['task', 'rm', String(id), '--json'],
      show: ['task', 'show', String(id), '--json'],
    };
    if (!args[op] || (op !== 'add' && !id)) return { ok: false, error: 'unknown task action' };
    return inbox.run(args[op], op === 'add' || op === 'edit' ? input ?? {} : undefined);
  });
  on('inbox:focus', (_e, minutes: number | 'off') => {
    const arg = minutes === 'off' ? 'off' : String(Math.min(240, Math.max(1, Math.round(Number(minutes) || 0))));
    void inbox.run(['focus', arg]);
  });
  on('focus:music', (_e, cmd: string, arg?: { volume?: number }) => {
    if (cmd === 'play') focusPlayer.play(settings.focus.musicFile, arg?.volume ?? settings.focus.volume);
    else if (cmd === 'pause') focusPlayer.pause();
    else if (cmd === 'resume') focusPlayer.resume();
    else if (cmd === 'stop') focusPlayer.stop();
    else if (cmd === 'volume' && typeof arg?.volume === 'number') focusPlayer.setVolume(arg.volume);
  });

  // Focus music: your own file, copied next to ViperTerm's settings (Downloads can be tidied without losing it).
  handle('focus:choose-music', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    // The smoke run cannot click a file dialog: it picks a generated one-second tone (SYNTHETIC).
    const r = SMOKE ? { canceled: false, filePaths: [smokeTone(join(SMOKE, 'smoke tone.wav'))] } : await dialog.showOpenDialog(win!, { title: 'Focus music: pick an audio file', filters: [{ name: 'Audio', extensions: MUSIC_EXTENSIONS }], properties: ['openFile'] });
    const file = r.filePaths[0];
    if (r.canceled || !file) return undefined;
    try {
      const kept = adoptTrack(join(dataDir(), 'focus-music'), file);
      settings = mergeSettings(settings, { focus: { ...settings.focus, musicFile: kept, music: true } });
      writeSettings(settingsFile(), settings);
      broadcast('settings', settings);
      if (focusPlayer.state().on) focusPlayer.play(kept, settings.focus.volume);
      return { ok: true, name: trackTitle(kept) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  on('focus:remove-music', () => {
    focusPlayer.stop();
    if (settings.focus.musicFile) rmSync(settings.focus.musicFile, { force: true });
    settings = mergeSettings(settings, { focus: { ...settings.focus, musicFile: '' } });
    writeSettings(settingsFile(), settings);
    broadcast('settings', settings);
  });

  handle('inbox:status', () => inbox.status);
  handle('inbox:command', () => inbox.command ?? inbox.resolve());
  handle('inbox:log', () => inboxLog);
  on('inbox:restart', () => {
    if (!settings.devInbox.enabled) return;
    const before = settings.devInbox;
    reloadSettingsFromDisk();
    if (JSON.stringify(before) !== JSON.stringify(settings.devInbox)) return; // already restarted
    inboxLog.length = 0;
    inbox.restart();
  });

  const browser = (e: IpcMainEvent) => browsers.get(e.sender.id);
  on('browser:show', (e, b: Bounds) => browser(e)?.show(b));
  on('browser:hide', (e) => browser(e)?.hide());
  on('browser:navigate', (e, url: string) => browser(e)?.navigate(url));
  on('browser:back', (e) => browser(e)?.back());
  on('browser:forward', (e) => browser(e)?.forward());
  on('browser:reload', (e) => browser(e)?.reload());
  on('browser:external', (e) => browser(e)?.openExternal());

  // Smoke test: screenshots on request, then the renderer reports what it saw and the app quits.
  handle('smoke:shot', async (e, name: string) => {
    if (!SMOKE) return;
    const win = BrowserWindow.fromWebContents(e.sender);
    const img = await win?.webContents.capturePage();
    if (img) writeFileSync(join(SMOKE, `${name.replace(/[^\w-]/g, '')}.png`), img.toPNG());
  });
  handle('smoke:browser', (e) => browsers.get(e.sender.id)?.state());
  handle('smoke:server', () => smokePort);
  handle('smoke:opened', () => smokeOpened);
  // Real key presses through Chromium (keydown, char, keyup), as a person types them.
  handle('smoke:key', (e, keyCode: string, modifiers: ('shift' | 'alt' | 'control' | 'meta')[]) => {
    if (!SMOKE) return;
    e.sender.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
    if (keyCode === 'Enter' || keyCode.length === 1) e.sender.sendInputEvent({ type: 'char', keyCode: keyCode === 'Enter' ? '\r' : keyCode, modifiers });
    e.sender.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
  });
  on('smoke:result', (_e, result: unknown) => {
    if (!SMOKE) return;
    writeFileSync(join(SMOKE, 'result.json'), JSON.stringify(result, null, 2));
    const win = [...windows][0];
    void win?.webContents.capturePage().then((img) => {
      writeFileSync(join(SMOKE, 'screenshot.png'), img.toPNG());
      app.quit();
    });
  });
}

/** Branch and changed-file count for a folder; empty when it is not a git repo. */
function gitInfo(cwd: string): Promise<GitInfo> {
  return new Promise((resolve) => {
    if (!cwd || !existsSync(cwd)) return resolve({});
    execFile('git', ['-C', cwd, 'status', '--porcelain=v1', '--branch', '--untracked-files=normal'], { env: env(), timeout: 4000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) return resolve({});
      const lines = stdout.split('\n').filter(Boolean);
      const head = lines[0]?.startsWith('## ') ? lines.shift()!.slice(3) : '';
      const branch = head.replace(/^No commits yet on /, '').split('...')[0].replace(/^HEAD \(no branch\)$/, 'detached');
      execFile('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], { timeout: 3000 }, (e2, root) => resolve({ branch: branch || undefined, dirty: lines.length, root: e2 ? undefined : root.trim() }));
    });
  });
}

let smokePort: number | undefined;

/** Our own writes, so the file watcher does not reload what we just saved. */
let ownWrite = 0;

/** A hand edit of settings.json applies at once: no restart. */
function reloadSettingsFromDisk(): void {
  const next = readSettings(settingsFile());
  if (JSON.stringify(next) === JSON.stringify(settings)) return;
  const previousInbox = settings.devInbox;
  settings = next;
  signIn?.refresh();
  broadcast('settings', settings);
  syncInbox(previousInbox);
}

function watchSettings(): void {
  let timer: NodeJS.Timeout | undefined;
  try {
    mkdirSync(dataDir(), { recursive: true });
    watch(dataDir(), (_ev, name) => {
      if (name !== 'settings.json' || Date.now() - ownWrite < 1000) return;
      clearTimeout(timer);
      timer = setTimeout(reloadSettingsFromDisk, 300);
    });
  } catch {
    // no watcher: edits apply on ↻ or the next start
  }
}

/**
 * After Setup (the wizard writes ~/.dev-inbox/config.json and secrets.env), the Inbox reloads by itself,
 * and the demo turns off: real cards replace the synthetic ones.
 */
function watchDevInbox(): (() => void) | undefined {
  const home = env().DEV_INBOX_HOME || join(homedir(), '.dev-inbox');
  let timer: NodeJS.Timeout | undefined;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (settings.devInbox.demo && existsSync(join(home, 'config.json'))) {
        settings = mergeSettings(settings, { devInbox: { ...settings.devInbox, demo: false } });
        ownWrite = Date.now();
        writeSettings(settingsFile(), settings);
        broadcast('settings', settings);
      }
      inboxLog.length = 0;
      inbox.restart();
    }, 1500);
  };
  try {
    mkdirSync(home, { recursive: true, mode: 0o700 });
    const watcher = watch(home, (_ev, name) => {
      if (name === 'config.json' || name === 'secrets.env') changed();
    });
    return () => {
      watcher.close();
      clearTimeout(timer);
    };
  } catch {
    // no watcher: ↻ in the Inbox reloads
  }
}

let stopWatchingInbox: (() => void) | undefined;

/** Keep the menu, file watcher and event stream in sync on startup, palette changes and hand edits. */
function syncInbox(previous?: Settings['devInbox']): void {
  const { enabled } = settings.devInbox;
  if (previous?.enabled !== enabled) {
    Menu.setApplicationMenu(buildMenu({ newWindow: () => createWindow(), openSettings, inboxEnabled: enabled }));
    stopWatchingInbox?.();
    stopWatchingInbox = enabled && !SMOKE ? watchDevInbox() : undefined;
  }
  if (JSON.stringify(previous) !== JSON.stringify(settings.devInbox)) {
    inboxLog.length = 0;
    inbox.restart();
  }
}

function openSettings(): void {
  if (!existsSync(settingsFile())) writeSettings(settingsFile(), settings);
  void shell.openPath(settingsFile());
}

app.whenReady().then(async () => {
  if (SMOKE) smokePort = await startSmokeServer();
  initWelcome();
  settings = readSettings(settingsFile());
  if (needsUpgrade(settingsFile())) writeSettings(settingsFile(), settings);
  // Company sign-in for the browser panel's session: Entra device SSO, Kerberos, certificates.
  signIn = installSignIn(session.fromPartition('persist:viperterm-browser'), { entraEnabled: () => settings.browser.entraSso, integratedAuth: () => settings.browser.integratedAuth });
  installIntegration(integrationDir(), join(__dirname, '..', 'shell'));
  appHistory = readJson<string[]>(historyFile()) ?? [];
  initUpdater();
  registerIpc();
  watchSettings();
  syncInbox();
  createWindow();
  app.on('activate', () => {
    if (windows.size === 0) {
      restoreNext = true;
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // macOS keeps the app in the Dock; a smoke run quits.
  if (SMOKE || process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  updater?.cleanup();
  focusPlayer.stop();
  stopWatchingInbox?.();
  inbox.stop();
  ptys.killAll();
});
