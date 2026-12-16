/**
 * Team profiles: one file a team shares so a colleague gets the same environments, components, URL
 * templates and team links in a minute. ⌘E → Import shows what changes before anything is applied.
 *
 * A profile only describes pages to open. It never carries tokens, cookies, personal bookmarks, local
 * paths, hooks or commands to run: unknown fields and secret-looking values are dropped on import.
 */
import { normalizeEnvs, type ComponentDef, type EnvDef, type EnvSettings, type LinkDef } from './envs.js';
import type { Bookmark } from './links.js';

export const PROFILE_KIND = 'viperterm-profile';
export const PROFILE_FORMAT = 1;

export interface TeamProfile {
  kind: typeof PROFILE_KIND;
  format: number;
  /** Stable id, e.g. "payments". Importing a profile with the same id offers to replace it. */
  id: string;
  name: string;
  /** Raise it when you change the profile, so colleagues see an update. */
  revision: number;
  description?: string;
  environments: Pick<EnvSettings, 'list' | 'components' | 'links'> & Partial<Pick<EnvSettings, 'deployCommands' | 'afterDeploy'>>;
  /** Team links, shown in the Links panel while the profile is active. */
  links?: Bookmark[];
  /** Folder name fragments that select this profile, e.g. ["payments-", "billing"]. */
  folders?: string[];
}

export interface StoredProfile extends TeamProfile {
  importedAt: string;
  /** The version before the last replace, for Revert. */
  previous?: TeamProfile;
}

export interface ParsedProfile {
  profile?: TeamProfile;
  errors: string[];
  warnings: string[];
}

const SECRET = /token|secret|passw|cookie|session|api[-_]?key|auth|credential|bearer/i;
const ALLOWED_TOP = new Set(['kind', 'format', 'id', 'name', 'revision', 'description', 'environments', 'links', 'folders', '$schema']);
const ALLOWED_ENV = new Set(['list', 'components', 'links', 'deployCommands', 'afterDeploy']);

/** A URL template is valid when, with every {placeholder} filled, it is an http(s) address. */
export function validTemplate(url: string): boolean {
  // A template may start with a base-URL variable ({argoBase}/applications/…); that value is checked when it opens.
  if (/^\{[\w.-]+\}/.test(url)) return true;
  const filled = url.replace(/\{[\w.-]+\}/g, 'x');
  try {
    const u = new URL(filled);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function cleanVars(owner: string, vars: unknown, warnings: string[]): Record<string, string> | undefined {
  if (!vars || typeof vars !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars as Record<string, unknown>)) {
    if (typeof v !== 'string') continue;
    if (SECRET.test(k) || /^(gl|glpat|ghp|github_pat|xox[abp]|eyJ)[-_\w]{12,}/.test(v)) {
      warnings.push(`${owner}: dropped "${k}", it looks like a secret.`);
      continue;
    }
    out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

const uniqueBy = <T>(items: T[], key: (t: T) => string, what: string, warnings: string[]): T[] => {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = key(i);
    if (seen.has(k)) {
      warnings.push(`Duplicate ${what} "${k}" ignored.`);
      return false;
    }
    seen.add(k);
    return true;
  });
};

/** Reads and checks a profile file. Errors stop the import; warnings are shown in the preview. */
export function parseProfile(text: string): ParsedProfile {
  const errors: string[] = [];
  const warnings: string[] = [];
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { errors: [`Not valid JSON: ${(e as Error).message}`], warnings };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { errors: ['Not a ViperTerm profile.'], warnings };
  if (raw.kind !== PROFILE_KIND) errors.push(`Not a ViperTerm profile: "kind" must be "${PROFILE_KIND}".`);
  const format = Number(raw.format);
  if (!Number.isInteger(format) || format < 1) errors.push('Missing "format".');
  else if (format > PROFILE_FORMAT) errors.push(`Profile format ${format} needs a newer ViperTerm (this one reads format ${PROFILE_FORMAT}). Update ViperTerm and import again.`);
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!/^[a-z0-9][a-z0-9._-]{0,40}$/.test(id)) errors.push('"id" must be a short lowercase name, e.g. "payments-team".');
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : '';
  if (!name) errors.push('Missing "name".');
  for (const k of Object.keys(raw)) if (!ALLOWED_TOP.has(k)) warnings.push(`Ignored "${k}": profiles only carry environments, links and folders.`);
  const envRaw = (raw.environments ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(envRaw)) if (!ALLOWED_ENV.has(k)) warnings.push(`Ignored "environments.${k}".`);
  const env = normalizeEnvs(envRaw as never);

  const list: EnvDef[] = uniqueBy(env.list, (e) => e.name, 'environment', warnings).map((e) => {
    const vars = cleanVars(`Environment ${e.name}`, e.vars, warnings);
    return { name: e.name, ...(vars ? { vars } : {}) };
  });
  const envNames = new Set(list.map((e) => e.name));
  const components: ComponentDef[] = uniqueBy(env.components, (c) => c.name, 'component', warnings).map((c) => {
    const unknown = (c.envs ?? []).filter((e) => !envNames.has(e));
    if (unknown.length) warnings.push(`Component ${c.name}: unknown environments ${unknown.join(', ')}.`);
    const vars = cleanVars(`Component ${c.name}`, c.vars, warnings);
    const envs = (c.envs ?? []).filter((e) => envNames.has(e));
    return { name: c.name, ...(vars ? { vars } : {}), ...(envs.length ? { envs } : {}) };
  });
  const links: LinkDef[] = [];
  for (const l of env.links) {
    if (!validTemplate(l.url)) {
      warnings.push(`Link "${l.name}" skipped: "${l.url}" is not an http(s) address.`);
      continue;
    }
    links.push({ name: l.name, url: l.url, ...(l.envs?.length ? { envs: l.envs } : {}), ...(l.components?.length ? { components: l.components } : {}), ...(l.open ? { open: l.open } : {}) });
  }
  const teamLinks: Bookmark[] = (Array.isArray(raw.links) ? raw.links : [])
    .filter((b): b is Bookmark => !!b && typeof (b as Bookmark).url === 'string')
    .filter((b) => {
      const ok = /^https?:\/\/\S+$/i.test(b.url);
      if (!ok) warnings.push(`Team link "${b.name ?? b.url}" skipped: not an http(s) address.`);
      return ok;
    })
    .map((b) => ({ name: String(b.name || b.url), url: b.url, ...(b.note ? { note: String(b.note) } : {}) }));
  const folders = Array.isArray(raw.folders) ? raw.folders.filter((f): f is string => typeof f === 'string' && f.trim().length > 1) : undefined;
  if (errors.length) return { errors, warnings };
  return {
    errors,
    warnings,
    profile: {
      kind: PROFILE_KIND,
      format: PROFILE_FORMAT,
      id,
      name,
      revision: Number.isFinite(Number(raw.revision)) ? Number(raw.revision) : 1,
      ...(typeof raw.description === 'string' ? { description: raw.description } : {}),
      environments: {
        list,
        components,
        links,
        ...(Array.isArray(envRaw.deployCommands) ? { deployCommands: env.deployCommands } : {}),
        ...(envRaw.afterDeploy ? { afterDeploy: env.afterDeploy } : {}),
      },
      ...(teamLinks.length ? { links: teamLinks } : {}),
      ...(folders?.length ? { folders } : {}),
    },
  };
}

export interface ChangeSet {
  added: string[];
  removed: string[];
  changed: string[];
}
export interface ProfileDiff {
  environments: ChangeSet;
  components: ChangeSet;
  links: ChangeSet;
  teamLinks: ChangeSet;
  /** Nothing changes: importing again is safe and adds no duplicates. */
  same: boolean;
}

function diffBy<T>(before: T[], after: T[], key: (t: T) => string): ChangeSet {
  const a = new Map(before.map((t) => [key(t), JSON.stringify(t)]));
  const b = new Map(after.map((t) => [key(t), JSON.stringify(t)]));
  return {
    added: [...b.keys()].filter((k) => !a.has(k)),
    removed: [...a.keys()].filter((k) => !b.has(k)),
    changed: [...b.keys()].filter((k) => a.has(k) && a.get(k) !== b.get(k)),
  };
}

const linkKey = (l: LinkDef) => [l.name, l.envs?.join(',') ?? '*', l.components?.join(',') ?? '*'].join(' · ');

/** What an import changes, compared with the profile you have (or nothing). */
export function diffProfile(before: TeamProfile | undefined, after: TeamProfile): ProfileDiff {
  const e = before?.environments;
  const d = {
    environments: diffBy(e?.list ?? [], after.environments.list, (x) => x.name),
    components: diffBy(e?.components ?? [], after.environments.components, (x) => x.name),
    links: diffBy(e?.links ?? [], after.environments.links, linkKey),
    teamLinks: diffBy(before?.links ?? [], after.links ?? [], (x) => x.url),
  };
  const same = Object.values(d).every((c) => !c.added.length && !c.removed.length && !c.changed.length);
  return { ...d, same };
}

/** Adds the profile, or replaces the one with the same id (keeping it for Revert). */
export function applyProfile(profiles: StoredProfile[], p: TeamProfile, now = new Date().toISOString()): StoredProfile[] {
  const old = profiles.find((x) => x.id === p.id);
  const { previous: _prev, importedAt: _at, ...oldProfile } = old ?? ({} as StoredProfile);
  const stored: StoredProfile = { ...p, importedAt: now, ...(old ? { previous: oldProfile as TeamProfile } : {}) };
  return old ? profiles.map((x) => (x.id === p.id ? stored : x)) : [...profiles, stored];
}

/** Brings back the version before the last import of this profile. */
export function revertProfile(profiles: StoredProfile[], id: string, now = new Date().toISOString()): StoredProfile[] {
  return profiles.map((x) => {
    if (x.id !== id || !x.previous) return x;
    const { previous: _p, importedAt: _a, ...current } = x;
    return { ...x.previous, importedAt: now, previous: current as TeamProfile };
  });
}

/** A profile file from environment settings (yours or an imported profile's), ready to share. */
export function exportProfile(meta: { id: string; name: string; revision?: number; description?: string; folders?: string[] }, env: EnvSettings | TeamProfile['environments'], links?: Bookmark[]): TeamProfile {
  return {
    kind: PROFILE_KIND,
    format: PROFILE_FORMAT,
    id: meta.id,
    name: meta.name,
    revision: meta.revision ?? 1,
    ...(meta.description ? { description: meta.description } : {}),
    environments: {
      list: env.list,
      components: env.components,
      links: env.links,
      ...(env.deployCommands ? { deployCommands: env.deployCommands } : {}),
      ...(env.afterDeploy ? { afterDeploy: env.afterDeploy } : {}),
    },
    ...(links?.length ? { links } : {}),
    ...(meta.folders?.length ? { folders: meta.folders } : {}),
  };
}

/** The environment settings in use: the active profile's, or your own. */
export function effectiveEnvs(own: EnvSettings, profile: TeamProfile | undefined): EnvSettings {
  if (!profile) return own;
  return {
    ...own,
    list: profile.environments.list,
    components: profile.environments.components,
    links: profile.environments.links,
    ...(profile.environments.deployCommands ? { deployCommands: profile.environments.deployCommands } : {}),
    ...(profile.environments.afterDeploy ? { afterDeploy: profile.environments.afterDeploy } : {}),
  };
}

/** The profile for a folder: the first whose "folders" fragment is in the path. */
export function profileForFolder<T extends TeamProfile>(profiles: T[], cwd: string | undefined): T | undefined {
  if (!cwd) return undefined;
  const parts = cwd.toLowerCase().split('/');
  return profiles.find((p) => p.folders?.some((f) => parts.some((part) => part.includes(f.toLowerCase()))));
}

export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'team';
