import { ImageAddon } from '@xterm/addon-image';
import { KittyFilter } from '../shared/kittyImages.js';
import { PlaceholderLayer } from './images.js';
import { findPaths } from '../shared/files.js';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebglAddon } from '@xterm/addon-webgl';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal, type IMarker } from '@xterm/xterm';
import { tabTitle, type IconInput, type TabTitle } from '../shared/tabs.js';
import { agentOf, commandName, isShell, parseNotify, parseOsc133, parseOsc7, parseViperOsc, VIPER_OSC } from '../shared/osc.js';
import type { GitInfo, PtyForeground, Settings } from '../shared/types.js';
import { api } from './api.js';
import { notify } from './focus.js';
import { dropText, pathsFromUriList } from '../shared/drop.js';
import { terminalTheme, THEMES } from './themes.js';

export type PaneStatus = 'idle' | 'running' | 'working' | 'your-turn' | 'attention' | 'done' | 'failed' | 'exited';

export interface CommandRecord {
  text?: string;
  start: number;
  end?: number;
  exit?: number;
  marker?: IMarker;
  /** First line of the command's output. */
  outMarker?: IMarker;
}

export interface PaneHooks {
  /** True when this pane is the one you are looking at (active pane, active tab, focused window). */
  isSeen(id: string): boolean;
  openLink(url: string, event: MouseEvent): void;
  openFile(file: { path: string; line?: number; column?: number }, event: MouseEvent): void;
  onExit(id: string): void;
  /** The `viperterm` / `vt` shell command (already checked against this shell's nonce). */
  onVt(id: string, args: string[]): void;
  /** A command finished (for the activity list and deploy links). */
  onCommand(id: string, rec: CommandRecord): void;
  changed(): void;
}

/** An agent without output for this long waits for you. */
const QUIET_MS = 3000;
const MIN_TURN_MS = 2000;

/** One terminal pane: an xterm.js view, its process, and what the shell integration told us. */
export class TermPane {
  readonly el = document.createElement('div');
  readonly term: Terminal;
  readonly fit = new FitAddon();
  readonly search = new SearchAddon();
  private opened = false;
  private spawned = false;
  private observer?: ResizeObserver;
  private fitQueued = false;

  cwd?: string;
  title?: string;
  fg = '';
  fgAll: string[] = [];
  agent?: string;
  integration = false;
  current?: CommandRecord;
  last?: CommandRecord;
  prompts: IMarker[] = [];
  attention?: string;
  unseen?: 'done' | 'failed';
  lastOutput = 0;
  /** Something ended here while you were elsewhere: a command, or an agent's turn. */
  finished?: { at: number; text?: string; failed: boolean };
  /** When the agent's current stretch of output began, and whether you saw its last part. */
  private turnStart?: number;
  private outputSeen = true;
  private images?: PlaceholderLayer;
  private graphics = new KittyFilter();
  exited?: number;
  error?: string;
  git: GitInfo = {};
  private nonce?: string;
  private gitTimer?: number;
  private pendingInput?: string;
  private pendingCmd?: string;

  constructor(
    readonly id: string,
    settings: Settings,
    private hooks: PaneHooks,
    opts: { cwd?: string; input?: string } = {},
  ) {
    this.cwd = opts.cwd;
    this.pendingInput = opts.input;
    this.el.className = 'term-host';
    this.acceptDrops();
    this.term = new Terminal({
      allowProposedApi: true,
      fontFamily: settings.fontFamily,
      fontSize: settings.fontSize,
      lineHeight: settings.lineHeight,
      scrollback: settings.scrollback,
      macOptionIsMeta: settings.macOptionIsMeta,
      macOptionClickForcesSelection: true,
      cursorBlink: true,
      cursorStyle: 'bar',
      theme: terminalTheme(settings.theme, settings.backgroundArt),
      minimumContrastRatio: THEMES[settings.theme].minimumContrastRatio ?? 1,
      overviewRuler: { width: 8 },
      allowTransparency: true,
      // Links whose text hides the address (OSC 8, as Claude Code prints them). Without this, xterm asks with a
      // warning and then opens a window the app blocks. The address shows as a tooltip, and it takes ⌘+click.
      linkHandler: {
        activate: (event, uri) => this.hooks.openLink(uri, event),
        hover: (_event, uri) => (this.el.title = uri),
        leave: () => this.el.removeAttribute('title'),
        // file:// links open the file; openLink ignores every other scheme.
        allowNonHttpProtocols: true,
      },
    });
    this.term.loadAddon(this.fit);
    this.term.loadAddon(this.search);
    this.term.loadAddon(new Unicode11Addon());
    this.term.unicode.activeVersion = '11';
    this.term.loadAddon(new WebLinksAddon((event, uri) => this.hooks.openLink(uri, event)));
    this.linkFiles();
    if (settings.images) {
      // iTerm2 and Sixel pictures (imgcat, chafa), and Kitty placeholders (Claude Code).
      this.term.loadAddon(new ImageAddon());
      this.images = new PlaceholderLayer(this.term);
    }
    this.wire();
  }

  /** Paths that exist become links: ⌘+click opens the file, ⇧⌘+click shows it in its folder. */
  private linkFiles(): void {
    this.term.registerLinkProvider({
      provideLinks: (y, callback) => {
        const buf = this.term.buffer.active;
        let first = y - 1;
        while (first > 0 && buf.getLine(first)?.isWrapped) first--;
        // The whole logical line, with the cell of every character (wide characters take two).
        let text = '';
        const cells: { x: number; y: number }[] = [];
        for (let row = first; row < first + 20; row++) {
          const line = buf.getLine(row);
          if (!line || (row > first && !line.isWrapped)) break;
          for (let x = 0; x < line.length; x++) {
            const cell = line.getCell(x);
            if (!cell || !cell.getWidth()) continue;
            const chars = cell.getChars() || ' ';
            for (let i = 0; i < chars.length; i++) cells.push({ x: x + 1, y: row + 1 });
            text += chars;
          }
        }
        const found = findPaths(text);
        if (!found.length) return callback(undefined);
        const cwd = this.cwd;
        void api.findFiles(cwd, found.map((f) => f.path)).then((files) => {
          const links = found.flatMap((f, i) => {
            const file = files[i];
            if (!file) return [];
            return [{
              range: { start: cells[f.start], end: cells[f.end - 1] },
              text: text.slice(f.start, f.end),
              activate: (event: MouseEvent) => this.hooks.openFile({ path: file, line: f.line, column: f.column }, event),
              hover: () => (this.el.title = file),
              leave: () => this.el.removeAttribute('title'),
            }];
          });
          callback(links.length ? links : undefined);
        });
      },
    });
  }

  private wire(): void {
    const t = this.term;
    t.onData((d) => api.ptyWrite(this.id, d));
    t.onResize(({ cols, rows }) => this.spawned && api.ptyResize(this.id, cols, rows));
    t.onTitleChange((title) => {
      this.title = title.trim() || undefined;
      this.hooks.changed();
    });
    t.onBell(() => this.flag('Bell'));
    t.parser.registerOscHandler(7, (data) => {
      const cwd = parseOsc7(data);
      if (cwd && cwd !== this.cwd) {
        this.cwd = cwd;
        this.refreshGit();
        this.hooks.changed();
      }
      return true;
    });
    t.parser.registerOscHandler(133, (data) => {
      const m = parseOsc133(data);
      if (!m) return false;
      this.integration = true;
      if (m.mark === 'A') this.onPrompt();
      else if (m.mark === 'C') this.onCommandStart();
      else if (m.mark === 'D') this.onCommandEnd(m.exit);
      return true;
    });
    t.parser.registerOscHandler(VIPER_OSC, (data) => {
      const v = parseViperOsc(data);
      if (v && 'cmd' in v) this.pendingCmd = v.cmd;
      else if (v && 'vt' in v) {
        if (this.nonce && v.nonce === this.nonce) this.hooks.onVt(this.id, v.vt);
        else this.term.write('\r\n\x1b[31mviperterm: ignored a command without this shell\'s key\x1b[0m\r\n');
      }
      return true;
    });
    for (const ident of [9, 777] as const) {
      t.parser.registerOscHandler(ident, (data) => {
        const n = parseNotify(ident, data);
        if (!n) return false;
        this.flag(n.body, n.title);
        return true;
      });
    }
    // Cmd shortcuts belong to the app menu; a few common macOS line-editing keys map to readline keys.
    t.attachCustomKeyEventHandler((e) => {
      // Shift+Enter: a new line inside Claude Code, Codex and other agents instead of sending the prompt.
      // They read a line feed (Ctrl+J) as "insert newline"; a shell still runs the line, as with Enter.
      // Chromium fires keydown and then keypress for Enter: both must be stopped, or xterm sends \r after the \n.
      if (e.key === 'Enter' && e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.type === 'keydown') {
          e.preventDefault();
          api.ptyWrite(this.id, '\n');
        }
        return false;
      }
      if (e.type !== 'keydown') return !e.metaKey;
      // Linux: Ctrl+Shift (+Alt) shortcuts belong to the app menu, as ⌘ does on a Mac.
      if (api.platform !== 'darwin' && e.ctrlKey && e.shiftKey) return false;
      if (e.metaKey) {
        const map: Record<string, string> = { ArrowLeft: '\x01', ArrowRight: '\x05', Backspace: '\x15' };
        const seq = map[e.key];
        if (seq && !e.shiftKey && !e.altKey) {
          api.ptyWrite(this.id, seq);
          return false;
        }
        return false;
      }
      if (e.altKey && !this.term.options.macOptionIsMeta && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        api.ptyWrite(this.id, e.key === 'ArrowLeft' ? '\x1bb' : '\x1bf');
        return false;
      }
      return true;
    });
  }

  /** Drop files or folders from Finder: their escaped paths are typed at the cursor (an agent attaches them). */
  private acceptDrops(): void {
    const carries = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].some((t) => t === 'Files' || t === 'text/uri-list' || t === 'text/plain');
    this.el.addEventListener('dragover', (e) => {
      if (!carries(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = 'copy';
      this.el.classList.add('drop-target');
    });
    this.el.addEventListener('dragleave', () => this.el.classList.remove('drop-target'));
    this.el.addEventListener('drop', (e) => {
      this.el.classList.remove('drop-target');
      const dt = e.dataTransfer;
      if (!dt) return;
      e.preventDefault();
      let paths = [...dt.files].map((f) => api.pathForFile(f)).filter(Boolean);
      if (!paths.length) paths = pathsFromUriList(dt.getData('text/uri-list'));
      const text = paths.length ? dropText(paths) : dt.getData('text/plain');
      if (!text) return;
      this.term.paste(text);
      this.term.focus();
    });
  }

  /** A bell or a program notification. Shown as a badge (and a desktop notification) when you are not looking. */
  private flag(body: string, title?: string): void {
    if (this.hooks.isSeen(this.id)) return;
    const first = !this.attention;
    this.attention = body;
    // A bell or an agent asking for permission: urgent, it comes through focus mode too.
    if (first) notify(title || this.agent || this.label(), body === 'Bell' ? 'Needs you' : body, this.id, true);
    this.hooks.changed();
  }

  private onPrompt(): void {
    this.prompts.push(this.term.registerMarker(0));
    if (this.prompts.length > 2000) this.prompts.shift();
    if (this.pendingInput) {
      const input = this.pendingInput;
      this.pendingInput = undefined;
      // Typed, not run behind your back: you see the command, and aliases from your rc files work.
      setTimeout(() => api.ptyWrite(this.id, `${input}\r`), 60);
    }
  }

  private onCommandStart(): void {
    const text = this.pendingCmd;
    this.pendingCmd = undefined;
    this.current = { text, start: Date.now(), marker: this.prompts.at(-1), outMarker: this.term.registerMarker(0) };
    if (text) api.addHistory(text);
    this.hooks.changed();
  }

  private onCommandEnd(exit?: number): void {
    const rec = this.current;
    this.current = undefined;
    if (!rec) return;
    rec.end = Date.now();
    rec.exit = exit;
    this.last = rec;
    this.decorate(rec);
    this.hooks.onCommand(this.id, rec);
    this.refreshGit();
    const seconds = (rec.end - rec.start) / 1000;
    const failed = exit !== undefined && exit !== 0;
    if (!this.hooks.isSeen(this.id)) {
      this.unseen = failed ? 'failed' : 'done';
      this.finished = { at: rec.end, text: rec.text, failed };
      const limit = settingsRef.current?.notifyAfterSeconds ?? 15;
      if (limit > 0 && seconds >= limit) {
        notify(`${failed ? '✗' : '✓'} ${rec.text ?? 'Command'} ${failed ? `failed (exit ${exit})` : 'finished'}`, `${formatDuration(seconds)} · ${this.label()}`, this.id, failed);
      }
    }
    this.hooks.changed();
  }

  private decorate(rec: CommandRecord): void {
    if (!rec.marker || rec.marker.isDisposed) return;
    const failed = rec.exit !== undefined && rec.exit !== 0;
    const color = failed ? THEMES.viper.terminal.red! : THEMES.viper.terminal.green!;
    // (marks use the viper colors in every theme: green ok, red failed)
    const deco = this.term.registerDecoration({ marker: rec.marker, x: 0, width: 1, overviewRulerOptions: { color, position: 'left' } });
    deco?.onRender((el) => {
      el.classList.add('cmd-mark', failed ? 'fail' : 'ok');
      el.title = `${rec.text ?? 'command'} · ${failed ? `exit ${rec.exit}` : 'ok'} · ${formatDuration(((rec.end ?? rec.start) - rec.start) / 1000)}`;
    });
  }

  /** Put the pane into a container. The first time, open the terminal and start the shell. */
  attach(container: HTMLElement): void {
    if (this.el.parentElement !== container) container.appendChild(this.el);
    if (!this.opened) {
      this.term.open(this.el);
      this.opened = true;
      try {
        const webgl = new WebglAddon();
        webgl.onContextLoss(() => webgl.dispose());
        this.term.loadAddon(webgl);
      } catch {
        // the DOM renderer still works
      }
      this.observer = new ResizeObserver(() => this.queueFit());
      this.observer.observe(this.el);
    }
    this.queueFit();
    if (!this.spawned) void this.spawn();
  }

  private queueFit(): void {
    if (this.fitQueued) return;
    this.fitQueued = true;
    requestAnimationFrame(() => {
      this.fitQueued = false;
      if (!this.el.isConnected || this.el.clientWidth < 20 || this.el.clientHeight < 10) return;
      try {
        this.fit.fit();
      } catch {
        // not laid out yet
      }
    });
  }

  private async spawn(): Promise<void> {
    this.spawned = true;
    await new Promise((r) => requestAnimationFrame(r));
    try {
      this.fit.fit();
    } catch {
      // keep the default size
    }
    const r = await api.ptyCreate({ id: this.id, cwd: this.cwd, cols: this.term.cols, rows: this.term.rows });
    if (r.ok) {
      this.nonce = r.nonce;
    } else {
      this.error = r.error;
      this.term.write(`\r\n\x1b[31mCould not start the shell: ${r.error}\x1b[0m\r\n`);
      this.hooks.changed();
      return;
    }
    // Without shell integration there is no prompt mark; type the queued input after a short wait.
    if (this.pendingInput) {
      setTimeout(() => {
        if (this.pendingInput && !this.integration) {
          const input = this.pendingInput;
          this.pendingInput = undefined;
          api.ptyWrite(this.id, `${input}\r`);
        }
      }, 2500);
    }
  }

  /** Branch and changes for the footer; at most every 1.5 s. */
  refreshGit(): void {
    if (this.gitTimer) return;
    this.gitTimer = window.setTimeout(async () => {
      this.gitTimer = undefined;
      if (!this.cwd) return;
      const g = await api.gitInfo(this.cwd);
      if (JSON.stringify(g) !== JSON.stringify(this.git)) {
        this.git = g;
        this.hooks.changed();
      }
    }, 300);
  }

  write(data: string): void {
    const now = Date.now();
    if (this.turnStart === undefined || now - this.lastOutput >= QUIET_MS) this.turnStart = now;
    this.lastOutput = now;
    this.outputSeen = this.hooks.isSeen(this.id);
    if (!this.images) return this.term.write(data);
    const { text, commands } = this.graphics.push(data);
    for (const c of commands) this.images.apply(c);
    this.term.write(text);
  }

  setForeground(f: PtyForeground): void {
    const changed = f.command !== this.fg || f.all.join('\n') !== this.fgAll.join('\n');
    this.fg = f.command;
    this.fgAll = f.all;
    const agent = f.all.map(agentOf).find(Boolean);
    if (agent !== this.agent) this.agent = agent;
    if (changed) this.hooks.changed();
  }

  /** An agent that wrote for a while and went quiet, with nobody looking, finished its turn. Called every second. */
  checkTurn(now = Date.now()): void {
    if (this.turnStart === undefined || now - this.lastOutput < QUIET_MS) return;
    const worked = this.lastOutput - this.turnStart;
    this.turnStart = undefined;
    // A short burst is a redraw (a resize, a clock in its status line), not work.
    if (!this.agent || worked < MIN_TURN_MS || this.outputSeen || this.hooks.isSeen(this.id)) return;
    this.finished = { at: now, failed: false };
    this.hooks.changed();
  }

  seen(): void {
    if (this.attention || this.unseen || this.finished) {
      this.finished = undefined;
      this.attention = undefined;
      this.unseen = undefined;
      this.hooks.changed();
    }
  }

  status(now = Date.now()): PaneStatus {
    if (this.exited !== undefined) return 'exited';
    if (this.attention) return 'attention';
    if (this.agent) return now - this.lastOutput < QUIET_MS ? 'working' : 'your-turn';
    if (this.current || !isShell(this.fg)) return 'running';
    if (this.unseen) return this.unseen;
    return 'idle';
  }

  /** The command running now: the line you typed (shell integration), else the foreground program. */
  runningCommand(): string | undefined {
    if (this.current?.text) return this.current.text;
    return isShell(this.fg) ? undefined : commandName(this.fg);
  }

  /** What the tab shows: the agent and its topic, the running command, or the folder and branch. */
  describe(custom?: string): TabTitle {
    return tabTitle({ custom, agent: this.agent, programTitle: this.title, command: this.runningCommand(), cwd: this.cwd, home: homeDir(), branch: this.git.branch });
  }

  /** What the tab's icon can come from. A command counts after half a second, so a quick one does not flash. */
  iconInput(now = Date.now()): IconInput {
    const brief = !!this.current && now - this.current.start < 500;
    return { agent: this.agent, command: brief ? undefined : this.runningCommand(), project: this.git.project, lastCommand: this.last?.text, repo: !!this.git.branch };
  }

  /** Text the last finished command printed (between its start and the next prompt). */
  lastCommandOutput(): string | undefined {
    const rec = this.last;
    const start = rec?.outMarker && !rec.outMarker.isDisposed ? rec.outMarker.line : rec?.marker && !rec.marker.isDisposed ? rec.marker.line + 1 : undefined;
    if (start === undefined) return undefined;
    const buf = this.term.buffer.active;
    const next = this.prompts.at(-1);
    const end = next && !next.isDisposed && next.line >= start ? next.line : buf.length;
    const lines: string[] = [];
    for (let i = start; i < end; i++) {
      const line = buf.getLine(i);
      if (!line) continue;
      const text = line.translateToString(true);
      // Wrapped lines continue the previous one.
      if (line.isWrapped && lines.length) lines[lines.length - 1] += text;
      else lines.push(text);
    }
    while (lines.length && !lines.at(-1)!.trim()) lines.pop();
    return lines.join('\n');
  }

  /** Short label for notifications and the palette. */
  label(): string {
    return this.describe().title;
  }

  busy(): boolean {
    return !!this.fg && !isShell(this.fg);
  }

  /** Scroll to the previous or next prompt from the top of the view. */
  jumpPrompt(dir: -1 | 1): void {
    const top = this.term.buffer.active.viewportY;
    const lines = this.prompts.filter((m) => !m.isDisposed).map((m) => m.line);
    const target = dir < 0 ? lines.filter((l) => l < top).at(-1) : lines.find((l) => l > top);
    if (target !== undefined) this.term.scrollToLine(target);
    else if (dir > 0) this.term.scrollToBottom();
  }

  applySettings(s: Settings): void {
    const o = this.term.options;
    o.fontFamily = s.fontFamily;
    o.fontSize = s.fontSize;
    o.lineHeight = s.lineHeight;
    o.macOptionIsMeta = s.macOptionIsMeta;
    o.theme = terminalTheme(s.theme, s.backgroundArt);
    o.minimumContrastRatio = THEMES[s.theme].minimumContrastRatio ?? 1;
    this.queueFit();
  }

  focus(): void {
    this.term.focus();
  }

  dispose(kill = true): void {
    this.observer?.disconnect();
    if (kill) api.ptyKill(this.id);
    this.images?.dispose();
    this.term.dispose();
    this.el.remove();
  }
}

export const settingsRef: { current?: Settings } = {};
let home = '';
export const setHomeDir = (h: string) => (home = h);
const homeDir = () => home;

export function formatDuration(seconds: number): string {
  if (seconds < 1) return `${Math.round(seconds * 1000)}ms`;
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m < 60 ? `${m}m ${s}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** All panes in this window. Output and process info are routed here by pane id. */
export class Terminals {
  private panes = new Map<string, TermPane>();
  private listeners = new Set<() => void>();
  version = 0;

  constructor(private hooks: Omit<PaneHooks, 'changed'>) {
    api.onPtyData((id, data) => this.panes.get(id)?.write(data));
    api.onPtyExit((id, code) => {
      const p = this.panes.get(id);
      if (!p) return;
      p.exited = code;
      this.hooks.onExit(id);
    });
    api.onPtyForeground((list) => {
      for (const f of list) this.panes.get(f.id)?.setForeground(f);
    });
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  changed = () => {
    this.version++;
    for (const fn of this.listeners) fn();
  };

  create(id: string, settings: Settings, opts: { cwd?: string; input?: string } = {}): TermPane {
    const p = new TermPane(id, settings, { ...this.hooks, changed: this.changed }, opts);
    this.panes.set(id, p);
    return p;
  }

  get(id: string): TermPane | undefined {
    return this.panes.get(id);
  }

  all(): TermPane[] {
    return [...this.panes.values()];
  }

  dispose(id: string, kill = true): void {
    this.panes.get(id)?.dispose(kill);
    this.panes.delete(id);
    this.changed();
  }
}
