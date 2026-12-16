import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { normalizeEnvs } from '../shared/envs.js';
import { normalizeBookmarks } from '../shared/links.js';
import { isSkillPack } from '../shared/tabs.js';
import { parseProfile, type StoredProfile } from '../shared/profiles.js';
import { DEFAULT_SETTINGS, THEME_NAMES, type Settings } from '../shared/types.js';

/** Settings live in one JSON file you can edit by hand. Unknown or broken values fall back to defaults. */
export function readSettings(file: string): Settings {
  try {
    if (!existsSync(file)) return { ...DEFAULT_SETTINGS };
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<Settings>;
    // Up to 0.5.0 the default theme was viper. Those still on it move once to the new default, graphite;
    // a theme picked on purpose (daylight, matrix) stays.
    if ((raw.settingsVersion ?? 1) < 2 && (raw.theme === 'viper' || raw.theme === undefined)) raw.theme = 'graphite';
    return mergeSettings(DEFAULT_SETTINGS, { ...raw, settingsVersion: 2 });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function mergeSettings(base: Settings, patch: Partial<Settings>): Settings {
  const out: Settings = { ...base, ...patch, devInbox: { ...base.devInbox, ...(patch.devInbox ?? {}) } };
  if (typeof out.fontSize !== 'number' || out.fontSize < 6 || out.fontSize > 48) out.fontSize = base.fontSize;
  if (!THEME_NAMES.includes(out.theme)) out.theme = base.theme;
  out.environments = normalizeEnvs({ ...base.environments, ...(patch.environments ?? {}) } as never);
  if (out.links !== 'browser' && out.links !== 'external') out.links = base.links;
  if (typeof out.browserEnv !== 'boolean') out.browserEnv = base.browserEnv;
  if (!Array.isArray(out.skillPacks)) out.skillPacks = base.skillPacks;
  out.skillPacks = out.skillPacks.filter(isSkillPack);
  out.bookmarks = normalizeBookmarks({ ...base.bookmarks, ...(patch.bookmarks ?? {}) });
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

export function writeSettings(file: string, s: Settings): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(s, null, 2)}\n`);
}
