/** Types shared by the main process, the preload bridge and the renderer. */

import { DEFAULT_VIPI, type VipiSettings } from './vipi.js';
import { DEFAULT_ENVS, type EnvSettings } from './envs.js';
import { DEFAULT_BOOKMARKS, type BookmarkSettings } from './links.js';
import { DEFAULT_SKILL_PACKS, type TabIconId } from './tabs.js';
import type { MonitorMode, SystemStats } from './monitor.js';
import type { StoredProfile } from './profiles.js';
import type { UpdateState } from './update.js';
import type { Welcome } from './welcome.js';

export const THEME_NAMES = ['graphite', 'viper', 'daylight', 'matrix', 'midnight'] as const;
export type ThemeName = (typeof THEME_NAMES)[number];
/** Where the tabs are: a row in the title bar, or a list on the left. */
export type TabBarPlace = 'top' | 'side';
export type LinkTarget = 'browser' | 'external';

export interface Settings {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  theme: ThemeName;
  tabBar: TabBarPlace;
  /** Ask GitHub for a newer version on start and every six hours. Off: only when you click Update. */
  checkUpdates: boolean;
  /** 2 since 0.5.1: graphite became the default theme. 3 since 0.9.1: links open in your default browser.
   *  4 since 0.12.0: Dev Inbox is off until you turn it on. */
  settingsVersion: number;
  /** Shell to run. Default: $SHELL, then /bin/zsh. */
  shell?: string;
  /** Emit prompt and command marks (OSC 133, OSC 7) through a small snippet. Never edits your rc files. */
  shellIntegration: boolean;
  /** Suggestions, syntax colors, typo fixes and completion in zsh (and what bash can do). Needs shellIntegration. */
  shellAssist: ShellAssist;
  /** Where Cmd+click on a link opens. Shift+Cmd+click opens the other one. */
  links: LinkTarget;
  /** Opens clicked files: a command (code, cursor, zed, idea…), "default" (the system's text editor) or "" to find one. */
  editor: string;
  /** Pictures in the terminal (Claude Code, imgcat, chafa). New tabs and panes follow a change. */
  images: boolean;
  /** Programs in ViperTerm that open a web page through $BROWSER (gh, vite, python) open it in the browser panel. */
  browserEnv: boolean;
  /** Agent skill packs ("owner/repo") that ViperTerm offers to install for Claude Code, Codex and Cursor. */
  skillPacks: string[];
  /** Quick links, plus the built-in AI docs and agentic-development learning lists (builtIn, on by default). */
  bookmarks: BookmarkSettings;
  /** Notify when a command that ran this long finishes in a tab you are not looking at. 0 turns it off. */
  notifyAfterSeconds: number;
  scrollback: number;
  /** Option acts as Meta (Alt). Off by default, so Option still types characters such as š or @. */
  macOptionIsMeta: boolean;
  /** Reopen your tabs, splits and folders on start. */
  restoreSession: boolean;
  /** Faint viper scales and silhouette behind the terminal. */
  backgroundArt: boolean;
  /** Environment links: open Argo CD, logs or the app for an environment and component (see README). */
  environments: EnvSettings;
  /** Team profiles (⌘E → Import): shared environments, components, URL templates and team links. */
  profiles: StoredProfile[];
  /** The profile in use; empty: your own environments. A profile whose "folders" match the tab's folder wins. */
  activeProfile: string;
  /** App for "Open in external terminal": Terminal, iTerm, Ghostty, Warp… */
  devInbox: {
    enabled: boolean;
    /** How to run Dev Inbox, e.g. "dev-inbox" or "node /path/to/dev-inbox/dist/cli.js". Default: found on PATH. */
    command?: string;
    /** Show SYNTHETIC demo cards (from the Guide). Off by default; Setup turns it off by itself. */
    demo?: boolean;
  };
  /** Focus mode (◎ top right): a timer, focus music, fewer interruptions. */
  focus: FocusSettings;
  /** Where links open when a site's sign-in does not work in the browser panel. */
  browser: BrowserSettings;
  /** Vipi on the status line, and the celebration when a long command passes after failing. */
  vipi: VipiSettings;
  /** The load widget over the terminal: "auto" (from 80%), "always" or "off". */
  monitor: MonitorMode;
  /** Status dots pulse and the load bars glide. Off by default: it costs about 7% of a processor core. */
  fullAnimations: boolean;
}

export interface FocusSettings {
  /** Length of a focus block. */
  minutes: number;
  /** A break after the block; 0: none. */
  breakMinutes: number;
  /** Play music while focusing. */
  music: boolean;
  /** Your own audio file (.mp3, .m4a, .wav…), kept in ViperTerm's folder; "" until you pick one. Played on a loop. */
  musicFile: string;
  /** 0–100. */
  volume: number;
  /** Hold notifications that can wait (finished commands, "your turn"). Permission prompts and failures still come. */
  holdNotifications: boolean;
  /** Close the side panel while focusing. */
  hidePanel: boolean;
  /** Also tell Dev Inbox (dev-inbox focus): its alerts let only "needs you now" through. */
  devInbox: boolean;
}

export interface ShellAssist {
  /** Gray suggestion from your history as you type; → accepts (zsh). */
  autosuggest: boolean;
  /** Syntax colors while you type: unknown commands red (zsh). */
  highlight: boolean;
  /** "correct gti to git?", and the closest commands for an unknown one. */
  autocorrect: boolean;
  /** Menu completion, case-insensitive matches, Up/Down search the history for what you typed. */
  completion: boolean;
  /** fzf (Ctrl+R, Ctrl+T) and zoxide (z), when you installed them. */
  tools: boolean;
}

/** What the shell assist found on this Mac, for the Guide. */
export interface ShellAssistInfo {
  shell: string;
  fzf: boolean;
  zoxide: boolean;
}

export interface BrowserSettings {
  /** The browser for ↗ and for the hosts below: "" is this Mac's default, or an app name such as "Google Chrome". */
  app: string;
  /** Hosts that always open in that browser, e.g. "gitlab.example.com" or "*.example.com" (company SSO that needs it). */
  external: string[];
  /** Microsoft sign-in in the panel with this Mac's SSO extension (Company Portal, Platform SSO). Default on. */
  entraSso: boolean;
  /** Extra hosts for Kerberos/NTLM sign-in, besides the company's Chrome/Edge policy ("*.corp.example.com"). */
  integratedAuth: string[];
}

/** Company sign-in support in the panel, for the Guide and the sign-in message. Never any credential. */
export interface SignInStatus {
  entra: {
    enabled: boolean;
    /** The native module is in this build. */
    module: 'ok' | 'missing';
    detail?: string;
    /** This Mac has a Microsoft SSO extension that ViperTerm may ask. */
    available: boolean;
    /** The last request: header names only. */
    last?: { at: string; ok: boolean; headers: string[]; error?: string };
  };
  /** Hosts that may use Kerberos/NTLM (company policy + yours). */
  integratedAuth: string[];
  /** Certificate rules from the company policy. */
  certRules: number;
  /** Managed Chrome/Edge policy files that were read. */
  policySources: string[];
}

/** Audio files focus music takes. Chromium plays all of them without extra codecs. */
export const MUSIC_EXTENSIONS = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'flac'];

export const DEFAULT_FOCUS: FocusSettings = { minutes: 50, breakMinutes: 10, music: true, musicFile: '', volume: 40, holdNotifications: true, hidePanel: false, devInbox: true };

export const DEFAULT_SETTINGS: Settings = {
  fontFamily: '"JetBrains Mono", "MesloLGS NF", "SF Mono", Menlo, monospace',
  fontSize: 13,
  lineHeight: 1.15,
  theme: 'graphite',
  tabBar: 'side',
  checkUpdates: true,
  settingsVersion: 4,
  shellIntegration: true,
  shellAssist: { autosuggest: true, highlight: true, autocorrect: true, completion: true, tools: true },
  links: 'external',
  editor: '',
  images: true,
  browserEnv: true,
  skillPacks: DEFAULT_SKILL_PACKS,
  bookmarks: DEFAULT_BOOKMARKS,
  notifyAfterSeconds: 15,
  scrollback: 10000,
  macOptionIsMeta: false,
  restoreSession: true,
  backgroundArt: true,
  environments: DEFAULT_ENVS,
  profiles: [],
  activeProfile: '',
  devInbox: { enabled: false },
  focus: DEFAULT_FOCUS,
  browser: { app: '', external: [], entraSso: true, integratedAuth: [] },
  vipi: DEFAULT_VIPI,
  monitor: 'auto',
  fullAnimations: false,
};

export interface GitInfo {
  root?: string;
  branch?: string;
  /** Changed files (staged, unstaged and untracked). */
  dirty?: number;
  /** The kind of project (React, Java…), also outside git. */
  project?: TabIconId;
}

export interface PtyCreate {
  id: string;
  cwd?: string;
  cols: number;
  rows: number;
}

/** The foreground process of a pane, read from `ps` (command line, so `node …/claude` still reads as claude). */
export interface PtyForeground {
  id: string;
  /** What you started (the oldest foreground process). */
  command: string;
  /** Every foreground command, oldest first. */
  all: string[];
}

export type LayoutNode =
  | { type: 'pane'; id: string; cwd?: string }
  | { type: 'split'; dir: 'row' | 'column'; a: LayoutNode; b: LayoutNode; ratio: number };

export interface SavedTab {
  title?: string;
  layout: LayoutNode;
  active?: string;
}

export interface SavedSession {
  version: 1;
  tabs: SavedTab[];
  activeTab: number;
  /** Tabs side by side: each leaf's id is the tab's index in `tabs`. */
  board?: LayoutNode;
  boardOn?: boolean;
}

/** A picture to show over the terminal. */
export type PicturePreview = { ok: true; path: string; name: string; bytes: number; url: string } | { ok: false; path: string; name: string; error: string };

/** The Dev Inbox `events` contract (JSON lines). Keep in step with dev-inbox/src/commands/watch.ts. */
export type InboxEvent =
  | { type: 'session'; id: string; kind: string; tool: string; where: string; state: string; waitingFor?: string; detail?: string; exitCode?: number; at: string }
  | { type: 'session.end'; id: string; at: string }
  | { type: 'card.added' | 'card.changed'; id: string; bucket: 'now' | 'today' | 'digest'; rule: string; reason: string; title: string; ref?: string; url?: string; kind?: string; category?: string; task?: InboxTaskInfo; at: string; synthetic?: boolean }
  | { type: 'card.removed'; id: string; title: string; at: string }
  | { type: 'ready'; id: string; version: string; protocol: number; synthetic: boolean; configured?: boolean; at: string }
  | ({ type: 'source' } & InboxSourceHealth);

/** A task's details on its card (Dev Inbox 0.4+). */
export interface InboxTaskInfo {
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  severity?: string;
  description?: string;
  goal?: string;
  due?: string;
  dueDateOnly?: boolean;
}

export type InboxStatus =
  | { state: 'off' }
  | { state: 'missing'; detail: string }
  | { state: 'starting'; command: string }
  | { state: 'running'; command: string; version?: string }
  /** The command runs, but it is a Dev Inbox without the commands ViperTerm needs (an old checkout). */
  | { state: 'incompatible'; command: string; detail: string; path?: string }
  | { state: 'error'; command: string; detail: string };

/** A Dev Inbox found on this Mac, from "Find Dev Inbox". */
export interface InboxCandidate {
  command: string;
  version?: string;
  ok: boolean;
  detail: string;
}

/** A source's health, from Dev Inbox's events stream. */
export interface InboxSourceHealth {
  id: string;
  ok: boolean;
  error?: string;
  stale?: boolean;
  items: number;
  at: string;
}

export interface BrowserState {
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  /** On a sign-in page: the page you asked for (used by "open in default browser" and "copy link"). */
  requested?: string;
  /** The page could not load. */
  error?: { url: string; code: number; text: string };
  /**
   * The sign-in provider refused this embedded browser (a rule of the company's SSO, e.g. a compliant
   * device or a supported browser). `requested` is the page to open in a real browser instead.
   */
  sso?: { provider: string; code?: string; reason: string; requested: string };
}

export interface FocusMusicState {
  on: boolean;
  playing: boolean;
  title: string;
  /** Always false since 0.6.1 (no player window to show: the music is your own file). */
  shown: boolean;
  volume: number;
  /** The file cannot be played. */
  error?: string;
}

/** A browser installed on this Mac, for "open in". */
export interface InstalledBrowser {
  name: string;
}

export type TaskOp = 'add' | 'edit' | 'done' | 'undo' | 'rm' | 'show';
export interface TaskInput {
  title?: string;
  priority?: 'P1' | 'P2' | 'P3' | 'P4';
  severity?: 'low' | 'medium' | 'high' | 'critical' | '';
  description?: string;
  link?: string;
  goal?: string;
  /** ISO time, a date (2026-12-19), or "" to clear. */
  due?: string;
}
export interface TaskRecord extends TaskInput {
  id: string;
  dueDateOnly?: boolean;
  createdAt: string;
  doneAt?: string;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Menu and shortcut actions sent from the main process to the focused window. */
export type MenuAction =
  | 'new-tab'
  | 'close'
  | 'split-right'
  | 'split-down'
  | 'focus-left'
  | 'focus-right'
  | 'focus-up'
  | 'focus-down'
  | 'next-tab'
  | 'prev-tab'
  | 'palette'
  | 'history'
  | 'toggle-inbox'
  | 'toggle-browser'
  | 'find'
  | 'clear'
  | 'prompt-prev'
  | 'prompt-next'
  | 'font-bigger'
  | 'font-smaller'
  | 'font-reset'
  | 'toggle-activity'
  | 'toggle-envs'
  | 'new-agent'
  | 'toggle-links'
  | 'toggle-guide'
  | 'next-attention'
  | 'copy-output'
  | 'external-page'
  | 'reopen-closed'
  | 'zoom-pane'
  | 'balance-splits'
  | 'move-tab-left'
  | 'move-tab-right'
  | 'rename-tab'
  | 'toggle-tab-bar'
  | 'check-updates'
  | 'pane-back'
  | 'pane-forward'
  | 'go-to'
  | 'toggle-board'
  | `tab-${number}`;

export interface ViperApi {
  platform: string;
  home: string;
  settings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<Settings>;
  openSettingsFile(): void;
  onSettings(cb: (s: Settings) => void): () => void;

  ptyCreate(req: PtyCreate): Promise<{ ok: true; nonce: string } | { ok: false; error: string }>;
  gitInfo(cwd: string): Promise<GitInfo>;
  /** What to show on start; only the first window gets an answer. */
  welcome(): Promise<Welcome | undefined>;
  /** The tour or the news was closed: do not show it again. */
  welcomeSeen(): void;
  updateState(): Promise<UpdateState>;
  updateCheck(): Promise<UpdateState>;
  updateDownload(): Promise<UpdateState>;
  /** Quits, swaps the app and opens it again. */
  updateInstall(): void;
  onUpdate(cb: (s: UpdateState) => void): () => void;
  about(): Promise<{ version: string; arch: string; rosetta: boolean; electron: string }>;
  /** Agent commands found on your PATH, e.g. ["claude", "codex"]. */
  agentsInstalled(): Promise<string[]>;
  /** Skill packs from the list that are not installed yet. */
  skillsMissing(packs: string[]): Promise<string[]>;
  ptyWrite(id: string, data: string): void;
  ptyResize(id: string, cols: number, rows: number): void;
  ptyKill(id: string): void;
  onPtyData(cb: (id: string, data: string) => void): () => void;
  onPtyExit(cb: (id: string, code: number) => void): () => void;
  onPtyForeground(cb: (list: PtyForeground[]) => void): () => void;

  loadSession(): Promise<SavedSession | undefined>;
  saveSession(s: SavedSession): void;
  history(): Promise<string[]>;
  addHistory(cmd: string): void;

  notify(title: string, body: string, paneId?: string): void;
  onFocusPane(cb: (paneId: string) => void): () => void;
  setBadge(count: number): void;
  openExternal(url: string): void;
  /** For each printed path, the file it means from that folder, or null. */
  findFiles(cwd: string | undefined, paths: string[]): Promise<(string | null)[]>;
  openFile(path: string, at: { line?: number; column?: number; reveal?: boolean }): void;
  /** Reads a picture on this computer, as a data: URL. */
  previewPicture(path: string): Promise<PicturePreview>;
  systemStats(): Promise<SystemStats>;
  onMenu(cb: (a: MenuAction) => void): () => void;

  inboxStatus(): Promise<InboxStatus>;
  inboxCommand(): Promise<string | undefined>;
  inboxRestart(): void;
  inboxFind(): Promise<InboxCandidate[]>;
  /** The path of a file dropped from Finder ('' for files that are not on disk). */
  pathForFile(file: File): string;
  profileOpen(): Promise<{ file: string; text: string; error?: string } | undefined>;
  profileSave(name: string, text: string): Promise<string | undefined>;
  /** Writes the active profile's Dev Inbox defaults to a file for `dev-inbox wizard --profile`. */
  profileInboxFile(p: { id: string; name: string; inbox: unknown }): Promise<string>;
  onInboxEvent(cb: (e: InboxEvent) => void): () => void;
  /** Your own tasks through `dev-inbox task … --json`. */
  inboxTask(op: TaskOp, id?: string, input?: TaskInput): Promise<{ ok: boolean; task?: TaskRecord; error?: string }>;
  /** `dev-inbox focus <minutes|off>`: Dev Inbox alerts let only "needs you now" through. */
  inboxFocus(minutes: number | 'off'): void;

  /** Plays settings.focus.musicFile; pause, resume, stop, volume. */
  focusMusic(cmd: 'play' | 'pause' | 'resume' | 'stop' | 'volume', arg?: { volume?: number }): void;
  /** Pick an audio file (.mp3…): copied into ViperTerm's folder and saved as the focus music. */
  focusChooseMusic(): Promise<{ ok: boolean; name?: string; error?: string } | undefined>;
  /** Forget the focus music file. */
  focusRemoveMusic(): void;
  onFocusMusic(cb: (s: FocusMusicState) => void): () => void;
  browsersInstalled(): Promise<InstalledBrowser[]>;
  browserSignIn(): Promise<SignInStatus>;
  shellAssistInfo(): Promise<ShellAssistInfo>;
  onInboxStatus(cb: (s: InboxStatus) => void): () => void;

  browserShow(bounds: Bounds): void;
  browserHide(): void;
  browserNavigate(url: string): void;
  browserBack(): void;
  browserForward(): void;
  browserReload(): void;
  browserOpenExternal(): void;
  onBrowserState(cb: (s: BrowserState) => void): () => void;
}

/** Test-only calls, active when VIPERTERM_SMOKE is set. */
export interface SmokeApi {
  smoke: boolean;
  smokeInbox: boolean;
  /** VIPERTERM_DEMO: build a demo scene for screenshots instead of running the checks. */
  smokeDemo: boolean;
  /** VIPERTERM_DEMO's value: "gif" records the animated demo frames. */
  smokeDemoKind: string;
  inboxLog(): Promise<InboxEvent[]>;
  smokeResult(r: unknown): void;
  smokeShot(name: string): Promise<void>;
  smokeBrowser(): Promise<BrowserState | undefined>;
  smokeServer(): Promise<number | undefined>;
  smokeKey(keyCode: string, modifiers: ('shift' | 'alt' | 'control' | 'meta')[]): Promise<void>;
  smokeOpened(): Promise<string[]>;
}
