/**
 * Team profiles: one file a team shares so a colleague gets the same environments, components, URL
 * templates and team links in a minute. ⌘E → Import shows what changes before anything is applied.
 *
 * A profile only describes pages to open. It never carries tokens, cookies, personal bookmarks, local
 * paths, hooks, commands or command patterns: unknown fields and secret-looking values are dropped on
 * import. Deploy patterns ("deployCommands", "afterDeploy") stay personal settings.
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
  environments: Pick<EnvSettings, 'list' | 'components' | 'links'>;
  /** Team links, shown in the Links panel while the profile is active. */
  links?: Bookmark[];
  /** Folder name fragments that select this profile, e.g. ["payments-", "billing"]. */
  folders?: string[];
  /** Dev Inbox setup defaults for the team: hosts, boards, groups. Never tokens. */
  inbox?: InboxDefaults;
  /** Hosts whose company sign-in works only in a real browser: links to them open there, not in the panel. */
  browser?: { external?: string[] };
}

export interface JiraDefaults {
  /** Your name for this Jira when there are several ("Incident Management"). */
  label?: string;
  site?: string;
  /**
   * What the team follows: the full link of a board, dashboard, filter or JQL search (`url`), or an old board
   * `id`. `name` is the category its cards show ("Spring board"); other cards say "Jira · other".
   */
  boards?: Array<{ id?: number; url?: string; name?: string }>;
  approvalStatuses?: string[];
}

export interface InboxDefaults {
  /** One Jira, or several (another site, or boards under another name). */
  jira?: JiraDefaults | JiraDefaults[];
  gitlab?: { url?: string; groups?: string[]; projects?: string[] };
  microsoft?: { tenant?: string; clientId?: string; teams?: boolean; mail?: boolean; calendar?: boolean };
  /** Argo CD instances, each with a name shown on cards ("Test cluster", "Prod"). */
  argocd?: Array<{ label?: string; url: string; search?: string }>;
  /** VictoriaLogs for Dev Inbox health checks: its URL and the log field that names a service. */
  victorialogs?: { url?: string; serviceField?: string };
}

/** The Jira entries of a profile, whether it has one or several. */
export const jiraList = (i: InboxDefaults | undefined): JiraDefaults[] => (!i?.jira ? [] : Array.isArray(i.jira) ? i.jira : [i.jira]);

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
const ALLOWED_TOP = new Set(['kind', 'format', 'id', 'name', 'revision', 'description', 'environments', 'links', 'folders', 'inbox', 'browser', '$schema']);

/** Keys that look like credentials, anywhere in a value: a profile must never carry them. */
function secretPaths(v: unknown, path: string): string[] {
  if (!v || typeof v !== 'object') return [];
  return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => [...(SECRET.test(k) ? [`${path}.${k}`] : []), ...secretPaths(x, `${path}.${k}`)]);
}

/** The Dev Inbox section: only known fields of the right type; anything else is a warning. */
export function readInbox(raw: unknown, errors: string[], warnings: string[]): InboxDefaults | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push(`"inbox" must be an object, not ${kindOf(raw)}.`);
    return undefined;
  }
  const secrets = secretPaths(raw, 'inbox');
  if (secrets.length) {
    errors.push(`"${secrets[0]}": tokens and passwords never go in a profile. Each person enters them in the Dev Inbox wizard.`);
    return undefined;
  }
  const r = raw as Record<string, Record<string, unknown> | undefined>;
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const texts = (path: string, v: unknown) => {
    if (v === undefined) return undefined;
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) {
      errors.push(`"${path}" must be a list of text.`);
      return undefined;
    }
    const out = v.map((x) => x.trim()).filter(Boolean);
    return out.length ? out : undefined;
  };
  const url = (path: string, v: unknown) => {
    const t = text(v);
    if (t && !/^(https?:\/\/)?[\w.-]+(:\d+)?(\/\S*)?$/i.test(t)) {
      warnings.push(`"${path}" skipped: "${t}" is not a host or http(s) address.`);
      return undefined;
    }
    return t;
  };
  for (const k of Object.keys(r)) if (!['jira', 'gitlab', 'microsoft', 'argocd', 'victorialogs'].includes(k)) warnings.push(`Ignored "inbox.${k}".`);
  const out: InboxDefaults = {};
  const readJira = (j: Record<string, unknown>, path: string): JiraDefaults => {
    const boards = Array.isArray(j.boards)
      ? j.boards.flatMap((b, i): NonNullable<JiraDefaults['boards']> => {
          const o = (typeof b === 'number' ? { id: b } : typeof b === 'string' ? { url: b } : b) as { id?: unknown; name?: unknown; url?: unknown };
          const name = text(o?.name) ? { name: text(o.name) } : {};
          const link = text(o?.url);
          // A board, dashboard, filter or search link; Dev Inbox reads which one it is.
          if (link) {
            if (!/^https:\/\/[\w.-]+(:\d+)?\/\S*$/i.test(link) || !/\/boards\/\d+|rapidView=\d+|\/dashboards\/\d+|selectPageId=\d+|[?&]filter=\d+|\/filters\/\d+|[?&]jql=/i.test(link)) {
              warnings.push(`"${path}.boards[${i}]" skipped: "${link.slice(0, 80)}" is not a Jira board, dashboard, filter or search link.`);
              return [];
            }
            return [{ url: link, ...name }];
          }
          const id = Number(o?.id);
          if (!Number.isInteger(id) || id <= 0) {
            warnings.push(`"${path}.boards[${i}]" skipped: needs a board link (url) or a numeric board id.`);
            return [];
          }
          return [{ id, ...name }];
        })
      : undefined;
    const site = url(`${path}.site`, j.site);
    const approvalStatuses = texts(`${path}.approvalStatuses`, j.approvalStatuses);
    return { ...(text(j.label) ? { label: text(j.label) } : {}), ...(site ? { site } : {}), ...(boards?.length ? { boards } : {}), ...(approvalStatuses ? { approvalStatuses } : {}) };
  };
  if (Array.isArray(r.jira)) {
    const list = (r.jira as unknown[]).flatMap((j, i) => (j && typeof j === 'object' ? [readJira(j as Record<string, unknown>, `inbox.jira[${i}]`)] : (warnings.push(`"inbox.jira[${i}]" skipped: must be an object.`), [])));
    if (list.length) out.jira = list.length === 1 ? list[0] : list;
  } else if (r.jira) out.jira = readJira(r.jira, 'inbox.jira');
  const argoRaw = (r as Record<string, unknown>).argocd;
  if (argoRaw !== undefined) {
    const items = Array.isArray(argoRaw) ? argoRaw : [argoRaw];
    const list = items.flatMap((a, i) => {
      const o = (a ?? {}) as Record<string, unknown>;
      const u = url(`inbox.argocd[${i}].url`, o.url);
      if (!u) {
        warnings.push(`"inbox.argocd[${i}]" skipped: needs "url".`);
        return [];
      }
      return [{ url: u, ...(text(o.label) ? { label: text(o.label) } : {}), ...(text(o.search) ? { search: text(o.search) } : {}) }];
    });
    if (list.length) out.argocd = list;
  }
  if (r.victorialogs) {
    const v = url('inbox.victorialogs.url', r.victorialogs.url);
    out.victorialogs = { ...(v ? { url: v } : {}), ...(text(r.victorialogs.serviceField) ? { serviceField: text(r.victorialogs.serviceField) } : {}) };
  }
  if (r.gitlab) {
    const gUrl = url('inbox.gitlab.url', r.gitlab.url);
    const groups = texts('inbox.gitlab.groups', r.gitlab.groups);
    const projects = texts('inbox.gitlab.projects', r.gitlab.projects);
    out.gitlab = { ...(gUrl ? { url: gUrl } : {}), ...(groups ? { groups } : {}), ...(projects ? { projects } : {}) };
  }
  if (r.microsoft) {
    const m = r.microsoft;
    const flag = (k: 'teams' | 'mail' | 'calendar') => (typeof m[k] === 'boolean' ? { [k]: m[k] as boolean } : {});
    out.microsoft = { ...(text(m.tenant) ? { tenant: text(m.tenant) } : {}), ...(text(m.clientId) ? { clientId: text(m.clientId) } : {}), ...flag('teams'), ...flag('mail'), ...flag('calendar') };
  }
  return Object.keys(out).length ? out : undefined;
}
const ALLOWED_ENV = new Set(['list', 'components', 'links']);
const PERSONAL_ENV = new Set(['deployCommands', 'afterDeploy']);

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

const kindOf = (v: unknown) => (Array.isArray(v) ? 'a list' : v === null ? 'null' : typeof v === 'object' ? 'an object' : `a ${typeof v}`);

/** Field types, checked before anything is read: a wrong type gets an error that names the field. */
function shapeErrors(raw: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const want = (path: string, v: unknown, ok: boolean, what: string) => {
    if (v !== undefined && !ok) errors.push(`"${path}" must be ${what}, not ${kindOf(v)}.`);
  };
  const isObj = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  const named = (path: string, items: unknown, allowString: boolean) => {
    if (!Array.isArray(items)) return;
    items.forEach((it, i) => {
      if (allowString && typeof it === 'string') return;
      if (!isObj(it)) return errors.push(`"${path}[${i}]" must be ${allowString ? 'a name or ' : ''}an object, not ${kindOf(it)}.`);
      const o = it as Record<string, unknown>;
      if (typeof o.name !== 'string' || !o.name.trim()) errors.push(`"${path}[${i}].name" must be text.`);
      want(`${path}[${i}].vars`, o.vars, isObj(o.vars), 'an object of text values');
      for (const k of ['envs', 'components'] as const) want(`${path}[${i}].${k}`, o[k], Array.isArray(o[k]) && (o[k] as unknown[]).every((x) => typeof x === 'string'), 'a list of names');
      if ('url' in o || path.endsWith('links')) want(`${path}[${i}].url`, o.url ?? null, typeof o.url === 'string', 'text');
    });
  };
  want('environments', raw.environments, isObj(raw.environments), 'an object');
  want('links', raw.links, Array.isArray(raw.links), 'a list');
  want('folders', raw.folders, Array.isArray(raw.folders) && raw.folders.every((f) => typeof f === 'string'), 'a list of text');
  want('description', raw.description, typeof raw.description === 'string', 'text');
  want('revision', raw.revision, Number.isFinite(Number(raw.revision)), 'a number');
  if (isObj(raw.environments)) {
    const env = raw.environments as Record<string, unknown>;
    for (const k of ['list', 'components', 'links']) want(`environments.${k}`, env[k], Array.isArray(env[k]), 'a list');
    named('environments.list', env.list, true);
    named('environments.components', env.components, true);
    named('environments.links', env.links, false);
  }
  named('links', raw.links, false);
  return errors;
}

/** Reads and checks a profile file. Errors stop the import; warnings are shown in the preview. Never throws. */
export function parseProfile(text: string, { includeInbox = true } = {}): ParsedProfile {
  try {
    return readProfile(text, includeInbox);
  } catch (e) {
    return { errors: [`Could not read this profile: ${(e as Error).message}. Check the field types against the README example.`], warnings: [] };
  }
}

function readProfile(text: string, includeInbox: boolean): ParsedProfile {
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
  errors.push(...shapeErrors(raw));
  if (errors.length) return { errors, warnings };
  for (const k of Object.keys(raw)) if (!ALLOWED_TOP.has(k)) warnings.push(`Ignored "${k}": profiles only carry environments, links and folders.`);
  const envRaw = (raw.environments ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(envRaw)) {
    if (PERSONAL_ENV.has(k)) warnings.push(`Ignored "environments.${k}": deploy patterns and what happens after a deploy are personal settings, not part of a team profile.`);
    else if (!ALLOWED_ENV.has(k)) warnings.push(`Ignored "environments.${k}".`);
  }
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
    if (l.type === 'victorialogs' && !l.query) warnings.push(`Link "${l.name}": a VictoriaLogs link needs "query" (LogsQL); it opens the UI without one.`);
    links.push({
      name: l.name,
      url: l.url,
      ...(l.envs?.length ? { envs: l.envs } : {}),
      ...(l.components?.length ? { components: l.components } : {}),
      ...(l.open ? { open: l.open } : {}),
      ...(l.type ? { type: l.type } : {}),
      ...(l.query ? { query: l.query } : {}),
      ...(l.range ? { range: l.range } : {}),
    });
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
  const inbox = includeInbox ? readInbox(raw.inbox, errors, warnings) : undefined;
  const browserRaw = raw.browser as { external?: unknown } | undefined;
  const external = Array.isArray(browserRaw?.external)
    ? [...new Set(browserRaw.external.filter((h): h is string => typeof h === 'string').map((h) => h.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '')))].filter((h) => {
        const ok = /^(\*\.)?[a-z0-9.-]+(:\d+)?$/.test(h);
        if (!ok && h) warnings.push(`"browser.external": "${h}" skipped, not a host.`);
        return ok;
      })
    : undefined;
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
      environments: { list, components, links },
      ...(teamLinks.length ? { links: teamLinks } : {}),
      ...(folders?.length ? { folders } : {}),
      ...(inbox ? { inbox } : {}),
      ...(external?.length ? { browser: { external } } : {}),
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
  /** Folder fragments that pick this profile automatically. */
  folders: ChangeSet;
  /** Name or description changes, as readable lines. */
  details: string[];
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
// (diffBy compares the whole link, so a changed query or range counts as "changed".)

// An inactive integration leaves previously saved defaults alone, but does not share them.
export function profileForExport(active: StoredProfile, includeInbox: boolean): TeamProfile {
  const { importedAt, previous, inbox, ...profile } = active;
  return includeInbox && inbox ? { ...profile, inbox } : profile;
}

/** What an import changes, compared with the profile you have (or nothing). */
export function diffProfile(before: TeamProfile | undefined, after: TeamProfile): ProfileDiff {
  const e = before?.environments;
  const d = {
    environments: diffBy(e?.list ?? [], after.environments.list, (x) => x.name),
    components: diffBy(e?.components ?? [], after.environments.components, (x) => x.name),
    links: diffBy(e?.links ?? [], after.environments.links, linkKey),
    teamLinks: diffBy(before?.links ?? [], after.links ?? [], (x) => x.url),
    folders: diffBy(before?.folders ?? [], after.folders ?? [], (x) => x),
  };
  const details: string[] = [];
  if (before && before.name !== after.name) details.push(`Name: ${before.name} → ${after.name}`);
  if (before && (before.description ?? '') !== (after.description ?? '')) details.push('Description changed');
  if (JSON.stringify(before?.browser?.external ?? []) !== JSON.stringify(after.browser?.external ?? [])) details.push(`Open outside the panel: ${(after.browser?.external ?? []).join(', ') || 'none'}`);
  if (JSON.stringify(before?.inbox ?? null) !== JSON.stringify(after.inbox ?? null)) {
    const parts = (['jira', 'gitlab', 'microsoft', 'argocd', 'victorialogs'] as const).filter((k) => JSON.stringify(before?.inbox?.[k] ?? null) !== JSON.stringify(after.inbox?.[k] ?? null));
    const label = { microsoft: 'Teams/Outlook', jira: 'Jira', gitlab: 'GitLab', argocd: 'Argo CD', victorialogs: 'VictoriaLogs' } as const;
    details.push(`Dev Inbox defaults ${before?.inbox ? 'changed' : 'added'}: ${parts.map((k) => label[k]).join(', ')}`);
  }
  const same = !details.length && Object.values(d).every((c) => !c.added.length && !c.removed.length && !c.changed.length);
  return { ...d, details, same };
}

/** Adds the profile, or replaces the one with the same id (keeping it for Revert). An identical import
 * changes nothing, so the Revert point stays; only a new revision number is taken over. */
export function applyProfile(profiles: StoredProfile[], p: TeamProfile, now = new Date().toISOString()): StoredProfile[] {
  const old = profiles.find((x) => x.id === p.id);
  if (old && diffProfile(old, p).same) return profiles.map((x) => (x.id === p.id ? { ...x, revision: p.revision } : x));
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
export function exportProfile(meta: { id: string; name: string; revision?: number; description?: string; folders?: string[]; inbox?: InboxDefaults }, env: EnvSettings | TeamProfile['environments'], links?: Bookmark[]): TeamProfile {
  return {
    kind: PROFILE_KIND,
    format: PROFILE_FORMAT,
    id: meta.id,
    name: meta.name,
    revision: meta.revision ?? 1,
    ...(meta.description ? { description: meta.description } : {}),
    environments: { list: env.list, components: env.components, links: env.links },
    ...(links?.length ? { links } : {}),
    ...(meta.folders?.length ? { folders: meta.folders } : {}),
    ...(meta.inbox ? { inbox: meta.inbox } : {}),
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
