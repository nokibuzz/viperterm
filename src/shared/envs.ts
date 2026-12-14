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
}
export interface LinkDef {
  name: string;
  /** e.g. "https://argocd.{env}.example.com/applications/{component}" */
  url: string;
  /** Only for these environments. Default: all. */
  envs?: string[];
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

const asList = <T extends { name: string }>(items: (T | string)[] | undefined): T[] => (items ?? []).map((i) => (typeof i === 'string' ? ({ name: i } as T) : i)).filter((i) => i && typeof i.name === 'string' && i.name.trim());

/** Accepts the short form too: "list": ["dev", "prod"], "components": ["payments-api"]. */
export function normalizeEnvs(raw: Partial<Record<keyof EnvSettings, unknown>> | undefined): EnvSettings {
  const r = raw ?? {};
  return {
    list: asList<EnvDef>(r.list as (EnvDef | string)[]),
    components: asList<ComponentDef>(r.components as (ComponentDef | string)[]),
    links: Array.isArray(r.links) ? (r.links as LinkDef[]).filter((l) => l && typeof l.name === 'string' && typeof l.url === 'string') : [],
    deployCommands: Array.isArray(r.deployCommands) ? (r.deployCommands as string[]).filter((c) => typeof c === 'string' && c.trim()) : DEFAULT_ENVS.deployCommands,
    afterDeploy: r.afterDeploy === 'open' || r.afterDeploy === 'off' ? r.afterDeploy : 'ask',
  };
}

/**
 * Fill a template. {env} and {component} are URL-encoded; other values come from the env's and the
 * component's vars as written. Undefined when a placeholder has no value, or the result is not http(s).
 */
export function expandLink(link: LinkDef, env: EnvDef, component: ComponentDef | undefined): string | undefined {
  if (link.envs?.length && !link.envs.includes(env.name)) return undefined;
  const values: Record<string, string> = { ...(env.vars ?? {}), ...(component?.vars ?? {}), env: encodeURIComponent(env.name) };
  if (component) values.component = encodeURIComponent(component.name);
  let missing = false;
  const url = link.url.replace(/\{([\w.-]+)\}/g, (_, key: string) => {
    if (values[key] === undefined) {
      missing = true;
      return '';
    }
    return values[key];
  });
  if (missing || !/^https?:\/\//i.test(url)) return undefined;
  return url;
}

export interface ResolvedLink {
  name: string;
  url: string;
  env: string;
  component?: string;
}

export function linksFor(s: EnvSettings, envName: string, componentName?: string): ResolvedLink[] {
  const env = s.list.find((e) => e.name === envName);
  if (!env) return [];
  const component = componentName ? (s.components.find((c) => c.name === componentName) ?? { name: componentName }) : undefined;
  return s.links.flatMap((l) => {
    const url = expandLink(l, env, component);
    return url ? [{ name: l.name, url, env: env.name, component: component?.name }] : [];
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
