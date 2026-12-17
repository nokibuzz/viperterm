/**
 * Environment links: one URL template per tool, filled with an environment and a component.
 * Works for any web tool (Argo CD, Grafana, Kibana, the app itself) without an API token: it only opens pages.
 */

export interface EnvDef {
  name: string;
  /** Extra values for templates, e.g. { "host": "staging.example.com" }. */
  vars?: Record<string, string>;
}
export interface ComponentDef {
  name: string;
  vars?: Record<string, string>;
  /** Environments this component runs in. Default: all. */
  envs?: string[];
}
export interface LinkDef {
  name: string;
  /** e.g. "https://argocd.{env}.example.com/applications/{component}" */
  url: string;
  /** Only for these environments. Default: all. */
  envs?: string[];
  /** Only for these components. Default: all. */
  components?: string[];
  /** Where the link opens: the browser panel or your default browser. Default: the "links" setting. */
  open?: 'panel' | 'external';
  /**
   * "victorialogs": `url` is the VictoriaLogs UI (…/select/vmui/) and `query` a LogsQL template, e.g.
   * team:="payments" service_name:="{logsService}" environment:="{logsEnv}". Values are quoted safely and the
   * time range ("5m", "1h") is set in the UI. Missing values are named, never left empty.
   */
  type?: 'victorialogs';
  query?: string;
  range?: string;
}
export interface EnvSettings {
  list: EnvDef[];
  components: ComponentDef[];
  links: LinkDef[];
  /** Command lines that count as a deploy (prefix or substring match). */
  deployCommands: string[];
  /** After a deploy command succeeds: offer the links, open the first one, or do nothing. */
  afterDeploy: 'ask' | 'open' | 'off';
}

export const DEFAULT_ENVS: EnvSettings = {
  list: [],
  components: [],
  links: [],
  deployCommands: ['argocd app sync', 'helm upgrade', 'helm install', 'kubectl apply', 'kubectl rollout restart', 'make deploy', 'npm run deploy', './deploy'],
  afterDeploy: 'ask',
};

const strings = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : undefined);

const asList = <T extends { name: string }>(items: (T | string)[] | undefined): T[] => (Array.isArray(items) ? items : []).map((i) => (typeof i === 'string' ? ({ name: i } as T) : i)).filter((i) => i && typeof i.name === 'string' && i.name.trim());

/** Accepts the short form too: "list": ["dev", "prod"], "components": ["payments-api"]. */
export function normalizeEnvs(raw: Partial<Record<keyof EnvSettings, unknown>> | undefined): EnvSettings {
  const r = raw ?? {};
  return {
    list: asList<EnvDef>(r.list as (EnvDef | string)[]),
    components: asList<ComponentDef>(r.components as (ComponentDef | string)[]).map((c) => ({ ...c, envs: strings(c.envs) })),
    links: Array.isArray(r.links)
      ? (r.links as LinkDef[])
          .filter((l) => l && typeof l.name === 'string' && typeof l.url === 'string')
          .map((l) => ({
            ...l,
            envs: strings(l.envs),
            components: strings(l.components),
            open: l.open === 'external' || l.open === 'panel' ? l.open : undefined,
            type: l.type === 'victorialogs' ? l.type : undefined,
            query: typeof l.query === 'string' && l.query.trim() ? l.query.trim() : undefined,
            range: typeof l.range === 'string' && /^\d+[mhd]$/.test(l.range.trim()) ? l.range.trim() : undefined,
          }))
      : [],
    deployCommands: Array.isArray(r.deployCommands) ? (r.deployCommands as string[]).filter((c) => typeof c === 'string' && c.trim()) : DEFAULT_ENVS.deployCommands,
    afterDeploy: r.afterDeploy === 'open' || r.afterDeploy === 'off' ? r.afterDeploy : 'ask',
  };
}

/**
 * Fill a template. {env} and {component} are URL-encoded; other values come from the env's and the
 * component's vars as written. Undefined when a placeholder has no value, or the result is not http(s).
 */
export function expandLink(link: LinkDef, env: EnvDef, component: ComponentDef | undefined): string | undefined {
  return linkResult(link, env, component)?.url;
}

/** VictoriaLogs UI ranges that have a named "last …" choice. */
const VMUI_RELATIVE: Record<string, string> = { '5m': 'last_5_minutes', '15m': 'last_15_minutes', '30m': 'last_30_minutes', '1h': 'last_1_hour', '3h': 'last_3_hours', '6h': 'last_6_hours', '12h': 'last_12_hours', '24h': 'last_24_hours', '1d': 'last_24_hours', '2d': 'last_2_days', '7d': 'last_7_days' };

/** A value inside a LogsQL "…" string: backslash and quote escaped, line breaks dropped. */
export const logsqlValue = (v: string) => v.replace(/[\r\n]+/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"');

/** The VictoriaLogs UI (vmui) address for one LogsQL query over the last `range`. */
export function vmuiUrl(base: string, query: string, range = '5m'): string {
  const root = base.replace(/[?#].*$/, '').replace(/\/+$/, '');
  const ui = /\/select\/vmui$/.test(root) ? root : `${root.replace(/\/select(\/.*)?$/, '')}/select/vmui`;
  const rel = VMUI_RELATIVE[range];
  return `${ui}/?#/?query=${encodeURIComponent(query)}&g0.range_input=${encodeURIComponent(range)}${rel ? `&g0.relative_time=${rel}` : ''}`;
}

/**
 * A template for one environment and component: its URL, or the values it is missing (so the panel can
 * say "missing logsService for batch-job"). Undefined when the link does not apply to this pair at all.
 */
export function linkResult(link: LinkDef, env: EnvDef, component: ComponentDef | undefined): { url?: string; missing: string[] } | undefined {
  if (link.envs?.length && !link.envs.includes(env.name)) return undefined;
  if (link.components?.length && (!component || !link.components.includes(component.name))) return undefined;
  if (component && !runsIn(component, env.name)) return undefined;
  const raw: Record<string, string> = { ...(env.vars ?? {}), ...(component?.vars ?? {}), env: env.name };
  if (component) raw.component = component.name;
  const missing = new Set<string>();
  const fill = (template: string, enc: (k: string, v: string) => string) =>
    template.replace(/\{([\w.-]+)\}/g, (_, key: string) => {
      const v = raw[key];
      if (v === undefined || v === '') {
        missing.add(key);
        return '';
      }
      return enc(key, v);
    });
  let url: string;
  if (link.type === 'victorialogs' && link.query) {
    // Values go inside the LogsQL query (quoted), then the whole query is URL-encoded once.
    const query = fill(link.query, (_k, v) => logsqlValue(v));
    const base = fill(link.url, (k, v) => (k === 'env' || k === 'component' ? encodeURIComponent(v) : v));
    url = vmuiUrl(base, query, link.range ?? '5m');
  } else url = fill(link.url, (k, v) => (k === 'env' || k === 'component' ? encodeURIComponent(v) : v));
  if (missing.size) return { missing: [...missing] };
  if (!/^https?:\/\//i.test(url)) return { missing: [] };
  return { url, missing: [] };
}

/** Whether a component runs in an environment (no "envs" list: everywhere). */
export function runsIn(component: ComponentDef, envName: string): boolean {
  return !component.envs?.length || component.envs.includes(envName);
}

/** The components you can pick for an environment. */
export function componentsFor(s: EnvSettings, envName: string): ComponentDef[] {
  return s.components.filter((c) => runsIn(c, envName));
}

export interface ResolvedLink {
  name: string;
  url: string;
  env: string;
  component?: string;
  open?: 'panel' | 'external';
}

/** Links that apply to this pair but cannot open, with the values the profile is missing for it. */
export function missingLinks(s: EnvSettings, envName: string, componentName?: string): { name: string; missing: string[] }[] {
  const env = s.list.find((e) => e.name === envName);
  if (!env) return [];
  const component = componentName ? (s.components.find((c) => c.name === componentName) ?? { name: componentName }) : undefined;
  return s.links.flatMap((l) => {
    const r = linkResult(l, env, component);
    // Without a component, a missing value may be the component's: nothing to report until one is picked.
    if (!r || r.url || !r.missing.length || !component) return [];
    return [{ name: l.name, missing: r.missing }];
  });
}

export function linksFor(s: EnvSettings, envName: string, componentName?: string): ResolvedLink[] {
  const env = s.list.find((e) => e.name === envName);
  if (!env) return [];
  const component = componentName ? (s.components.find((c) => c.name === componentName) ?? { name: componentName }) : undefined;
  return s.links.flatMap((l) => {
    const url = expandLink(l, env, component);
    return url ? [{ name: l.name, url, env: env.name, component: component?.name, ...(l.open ? { open: l.open } : {}) }] : [];
  });
}

/** Which component a folder belongs to: the repo or folder name, matched against the list. */
export function guessComponent(s: EnvSettings, paths: (string | undefined)[]): string | undefined {
  const names = s.components.map((c) => c.name);
  for (const p of paths) {
    if (!p) continue;
    const parts = p.split('/').filter(Boolean).reverse();
    for (const part of parts) {
      const hit = names.find((n) => n.toLowerCase() === part.toLowerCase());
      if (hit) return hit;
    }
  }
  return undefined;
}

const words = (text: string) => text.toLowerCase().split(/[^\w.-]+/).filter(Boolean);

export function isDeployCommand(s: EnvSettings, cmd: string): boolean {
  const c = cmd.trim().toLowerCase();
  return s.deployCommands.some((d) => c.startsWith(d.toLowerCase()) || c.includes(` ${d.toLowerCase()}`));
}

/** Environment and component named in a command line, e.g. `helm upgrade payments-api -n staging`. */
export function parseDeploy(s: EnvSettings, cmd: string): { env?: string; component?: string } {
  const w = words(cmd);
  // Also "payments-api-prod" or "prod-payments-api": app names often join component and environment.
  const hasEnv = (e: string) => w.some((x) => x === e || x.endsWith(`-${e}`) || x.startsWith(`${e}-`) || x.endsWith(`_${e}`));
  const hasComponent = (c: string) => w.some((x) => x === c || x.startsWith(`${c}-`) || x.endsWith(`-${c}`) || x.startsWith(`${c}_`));
  const env = s.list.find((e) => hasEnv(e.name.toLowerCase()))?.name;
  const component = [...s.components].sort((a, b) => b.name.length - a.name.length).find((c) => hasComponent(c.name.toLowerCase()))?.name;
  return { env, component };
}
