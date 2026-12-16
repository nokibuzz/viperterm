/** Types shared by the main process, the preload bridge and the renderer. */

import { DEFAULT_ENVS, type EnvSettings } from './envs.js';
import { DEFAULT_BOOKMARKS, type BookmarkSettings } from './links.js';
import { DEFAULT_SKILL_PACKS } from './tabs.js';
import type { StoredProfile } from './profiles.js';

export type ThemeName = 'graphite' | 'viper' | 'daylight' | 'matrix';
export const THEME_NAMES: ThemeName[] = ['graphite', 'viper', 'daylight', 'matrix'];
export type LinkTarget = 'browser' | 'external';

export interface Settings {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  theme: ThemeName;
  /** 2 since 0.5.1: graphite became the default theme. */
  settingsVersion: number;
  /** Shell to run. Default: $SHELL, then /bin/zsh. */
  shell?: string;
  /** Emit prompt and command marks (OSC 133, OSC 7) through a small snippet. Never edits your rc files. */
  shellIntegration: boolean;
  /** Where Cmd+click on a link opens. Shift+Cmd+click opens the other one. */
  links: LinkTarget;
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
  };
}

export const DEFAULT_SETTINGS: Settings = {
  fontFamily: '"JetBrains Mono", "MesloLGS NF", "SF Mono", Menlo, monospace',
  fontSize: 13,
  lineHeight: 1.15,
  theme: 'graphite',
  settingsVersion: 2,
  shellIntegration: true,
  links: 'browser',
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
  devInbox: { enabled: true },
};

export interface GitInfo {
  root?: string;
  branch?: string;
  /** Changed files (staged, unstaged and untracked). */
  dirty?: number;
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
}

/** The Dev Inbox `events` contract (JSON lines). Keep in step with dev-inbox/src/commands/watch.ts. */
export type InboxEvent =
  | { type: 'session'; id: string; kind: string; tool: string; where: string; state: string; waitingFor?: string; detail?: string; exitCode?: number; at: string }
  | { type: 'session.end'; id: string; at: string }
  | { type: 'card.added' | 'card.changed'; id: string; bucket: 'now' | 'today' | 'digest'; rule: string; reason: string; title: string; ref?: string; url?: string; at: string; synthetic?: boolean }
  | { type: 'card.removed'; id: string; title: string; at: string }
  | { type: 'ready'; id: string; version: string; protocol: number; synthetic: boolean; at: string }
  | ({ type: 'source' } & InboxSourceHealth);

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
  inboxLog(): Promise<InboxEvent[]>;
  smokeResult(r: unknown): void;
  smokeShot(name: string): Promise<void>;
  smokeBrowser(): Promise<BrowserState | undefined>;
  smokeServer(): Promise<number | undefined>;
  smokeKey(keyCode: string, modifiers: ('shift' | 'alt' | 'control' | 'meta')[]): Promise<void>;
  smokeOpened(): Promise<string[]>;
}
