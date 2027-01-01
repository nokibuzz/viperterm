import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute } from 'node:path';
import { normalizeEnvs } from '../shared/envs.js';
import { normalizeBookmarks } from '../shared/links.js';
import { isSkillPack } from '../shared/tabs.js';
import { parseProfile, type StoredProfile } from '../shared/profiles.js';
import { MONITOR_MODES } from '../shared/monitor.js';
import { DEFAULT_VIPI, type VipiSettings } from '../shared/vipi.js';
import { DEFAULT_FOCUS, DEFAULT_SETTINGS, MUSIC_EXTENSIONS, THEME_NAMES, type BrowserSettings, type FocusSettings, type Settings, type ShellAssist } from '../shared/types.js';

/** Settings live in one JSON file you can edit by hand. Unknown or broken values fall back to defaults. */
export function readSettings(file: string): Settings {
  try {
    if (!existsSync(file)) return { ...DEFAULT_SETTINGS };
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<Settings>;
    // Up to 0.5.0 the default theme was viper. Those still on it move once to the new default, graphite;
    // a theme picked on purpose (daylight, matrix) stays.
    if ((raw.settingsVersion ?? 1) < 2 && (raw.theme === 'viper' || raw.theme === undefined)) raw.theme = 'graphite';
    // Up to 0.9.0 links opened in the browser panel by default. They move once to your default browser.
    if ((raw.settingsVersion ?? 1) < 3 && raw.links === 'browser') raw.links = 'external';
    // Up to 0.11.0 Dev Inbox was on by default. It turns off once, unless you set it up with your own command.
    if ((raw.settingsVersion ?? 1) < 4 && raw.devInbox?.enabled && !raw.devInbox.command && !(raw as { command?: unknown }).command) raw.devInbox = { ...raw.devInbox, enabled: false };
    return mergeSettings(DEFAULT_SETTINGS, { ...raw, settingsVersion: DEFAULT_SETTINGS.settingsVersion });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** True when the file is from an older version: save it once, so a one-time change is not made on every start. */
export function needsUpgrade(file: string): boolean {
  try {
    return ((JSON.parse(readFileSync(file, 'utf8')) as Partial<Settings>).settingsVersion ?? 1) < DEFAULT_SETTINGS.settingsVersion;
  } catch {
    return false;
  }
}

export function mergeSettings(base: Settings, patch: Partial<Settings>): Settings {
  const out: Settings = { ...base, ...patch, devInbox: { ...base.devInbox, ...(patch.devInbox ?? {}) } };
  if (typeof out.fontSize !== 'number' || out.fontSize < 6 || out.fontSize > 48) out.fontSize = base.fontSize;
  if (!THEME_NAMES.includes(out.theme)) out.theme = base.theme;
  if (out.tabBar !== 'top' && out.tabBar !== 'side') out.tabBar = base.tabBar;
  if (typeof out.checkUpdates !== 'boolean') out.checkUpdates = base.checkUpdates;
  out.environments = normalizeEnvs({ ...base.environments, ...(patch.environments ?? {}) } as never);
  if (out.links !== 'browser' && out.links !== 'external') out.links = base.links;
  if (typeof out.browserEnv !== 'boolean') out.browserEnv = base.browserEnv;
  if (!Array.isArray(out.skillPacks)) out.skillPacks = base.skillPacks;
  out.skillPacks = out.skillPacks.filter(isSkillPack);
  out.bookmarks = normalizeBookmarks({ ...base.bookmarks, ...(patch.bookmarks ?? {}) });
  out.focus = normalizeFocus({ ...base.focus, ...(patch.focus ?? {}) });
  out.shellAssist = normalizeAssist({ ...base.shellAssist, ...(patch.shellAssist ?? {}) });
  out.browser = normalizeBrowser({ ...base.browser, ...(patch.browser ?? {}) });
  out.vipi = normalizeVipi({ ...base.vipi, ...(patch.vipi ?? {}) });
  if (!MONITOR_MODES.includes(out.monitor)) out.monitor = base.monitor;
  if (typeof out.fullAnimations !== 'boolean') out.fullAnimations = base.fullAnimations;
  if (typeof out.devInbox.enabled !== 'boolean') out.devInbox.enabled = base.devInbox.enabled;
  if (typeof out.devInbox.demo !== 'boolean') delete out.devInbox.demo;
  // A common hand edit: "command" at the top level instead of inside "devInbox".
  const loose = (patch as { command?: unknown }).command;
  if (typeof loose === 'string' && loose.trim() && !out.devInbox.command) out.devInbox = { ...out.devInbox, command: loose.trim() };
  delete (out as { command?: unknown }).command;
  out.profiles = (Array.isArray(out.profiles) ? out.profiles : []).flatMap((p): StoredProfile[] => {
    const parsed = parseProfile(JSON.stringify(p));
    if (!parsed.profile) return [];
    const prev = p.previous ? parseProfile(JSON.stringify(p.previous)).profile : undefined;
    return [{ ...parsed.profile, importedAt: typeof p.importedAt === 'string' ? p.importedAt : new Date().toISOString(), ...(prev ? { previous: prev } : {}) }];
  });
  if (typeof out.activeProfile !== 'string' || (out.activeProfile && !out.profiles.some((p) => p.id === out.activeProfile))) out.activeProfile = '';
  delete (out as { externalTerminal?: unknown }).externalTerminal; // 0.5.0 only; replaced by vt ext
  return out;
}

const num = (v: unknown, min: number, max: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : def);

export function normalizeVipi(v: Partial<VipiSettings>): VipiSettings {
  const d = DEFAULT_VIPI;
  const name = typeof v.name === 'string' ? v.name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20) : '';
  return {
    enabled: typeof v.enabled === 'boolean' ? v.enabled : d.enabled,
    name: name || d.name,
    celebrate: typeof v.celebrate === 'boolean' ? v.celebrate : d.celebrate,
    celebrateAfterSeconds: num(v.celebrateAfterSeconds, 0, 3600, d.celebrateAfterSeconds),
  };
}

export function normalizeFocus(f: Partial<FocusSettings>): FocusSettings {
  const d = DEFAULT_FOCUS;
  // Your own audio file. Old YouTube links (musicUrl, before 0.6.1) are dropped: no ads, no web page.
  const file = typeof f.musicFile === 'string' && isAbsolute(f.musicFile) && new RegExp(`\\.(${MUSIC_EXTENSIONS.join('|')})$`, 'i').test(f.musicFile) ? f.musicFile : d.musicFile;
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  return {
    minutes: num(f.minutes, 5, 240, d.minutes),
    breakMinutes: num(f.breakMinutes, 0, 60, d.breakMinutes),
    music: bool(f.music, d.music),
    musicFile: file,
    volume: num(f.volume, 0, 100, d.volume),
    holdNotifications: bool(f.holdNotifications, d.holdNotifications),
    hidePanel: bool(f.hidePanel, d.hidePanel),
    devInbox: bool(f.devInbox, d.devInbox),
  };
}

/** Host patterns: "gitlab.example.com", "*.example.com" or a pasted URL (its host is kept). */
export function normalizeBrowser(b: Partial<BrowserSettings>): BrowserSettings {
  const hosts = (Array.isArray(b.external) ? b.external : [])
    .filter((h): h is string => typeof h === 'string')
    .map((h) => h.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, ''))
    .filter((h) => /^(\*\.)?[a-z0-9.-]+(:\d+)?$/.test(h));
  const app = typeof b.app === 'string' && /^[\w .()-]{0,60}$/.test(b.app) ? b.app.trim() : '';
  const integrated = (Array.isArray(b.integratedAuth) ? b.integratedAuth : []).filter((h): h is string => typeof h === 'string').map((h) => h.trim().toLowerCase()).filter((h) => /^(\*\.)?[a-z0-9.-]+$/.test(h));
  return { app, external: [...new Set(hosts)], entraSso: typeof b.entraSso === 'boolean' ? b.entraSso : true, integratedAuth: [...new Set(integrated)] };
}

export function writeSettings(file: string, s: Settings): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(s, null, 2)}\n`);
}

/** Each part of the shell assist is on unless set to false. */
export function normalizeAssist(a: Partial<ShellAssist> | undefined): ShellAssist {
  const v = (x: unknown) => x !== false;
  return { autosuggest: v(a?.autosuggest), highlight: v(a?.highlight), autocorrect: v(a?.autocorrect), completion: v(a?.completion), tools: v(a?.tools) };
}
