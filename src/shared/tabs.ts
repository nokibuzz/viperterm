/** Tab names, the agents ViperTerm can start, and agent skill packs. Pure functions, tested in test/. */

export interface TabInput {
  /** A name you gave the tab (double-click to rename). */
  custom?: string;
  /** Coding agent in the foreground, e.g. "Claude Code". */
  agent?: string;
  /** Title a program set (OSC 0/2). Claude Code puts the task topic there. */
  programTitle?: string;
  /** The command that is running now, if any. */
  command?: string;
  cwd?: string;
  home?: string;
  branch?: string;
}

export interface TabTitle {
  /** What runs in the tab: the agent, the command, or the folder. */
  title: string;
  /** One more hint: the agent's topic, the folder, or the git branch. */
  detail?: string;
}

export function folderName(cwd?: string, home?: string): string | undefined {
  if (!cwd) return undefined;
  if (home && cwd === home) return '~';
  return cwd.split('/').filter(Boolean).pop() ?? '/';
}

/** Drops spinner and emoji prefixes and shell-theme titles such as "me@host: ~/src". */
export function cleanProgramTitle(title: string | undefined, agent?: string): string | undefined {
  const t = (title ?? '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s+/g, ' ').trim();
  if (!t) return undefined;
  if (/^[\w.-]+@[\w.-]+:/.test(t)) return undefined;
  const lower = t.toLowerCase();
  if (agent && (lower === agent.toLowerCase() || agent.toLowerCase().startsWith(lower))) return undefined;
  return t.length > 40 ? `${t.slice(0, 39)}…` : t;
}

/** The part of a command line that names the work: "cd web && clear && npm run dev" → "npm run dev". */
export function mainCommand(command: string): string {
  const parts = command.split(/\s*(?:&&|\|\||;)\s*/).map((p) => p.trim()).filter(Boolean);
  const setup = /^(cd|clear|export|source|\.|nvm use|pushd|popd|set)(\s|$)/;
  return parts.filter((p) => !setup.test(p)).pop() ?? parts.pop() ?? command.trim();
}

export function shortCommand(command: string, max = 28): string {
  const c = mainCommand(command).replace(/\s+/g, ' ').trim();
  return c.length > max ? `${c.slice(0, max - 1)}…` : c;
}

export function tabTitle(i: TabInput): TabTitle {
  const folder = folderName(i.cwd, i.home);
  if (i.custom?.trim()) return { title: i.custom.trim(), detail: i.agent ?? folder };
  if (i.agent) return { title: i.agent, detail: cleanProgramTitle(i.programTitle, i.agent) ?? folder };
  if (i.command?.trim()) return { title: shortCommand(i.command), detail: folder };
  if (folder) return { title: folder, detail: i.branch };
  return { title: cleanProgramTitle(i.programTitle) ?? 'shell' };
}

const TOOLS = {
  npm: ['npm', 'npx'],
  yarn: ['yarn'],
  pnpm: ['pnpm', 'pnpx'],
  bun: ['bun', 'bunx'],
  deno: ['deno'],
  node: ['node', 'nodemon', 'tsx'],
  typescript: ['tsc', 'ts-node'],
  vite: ['vite', 'vitest'],
  nextjs: ['next'],
  angular: ['ng'],
  git: ['git', 'gh', 'glab', 'lazygit', 'tig'],
  docker: ['docker', 'docker-compose', 'podman', 'colima', 'lazydocker'],
  kubernetes: ['kubectl', 'k9s', 'helm', 'minikube', 'kubectx', 'kubens', 'stern'],
  terraform: ['terraform', 'tofu', 'terragrunt'],
  java: ['java', 'javac', 'jshell', 'jar'],
  maven: ['mvn', 'mvnw', 'mvnd'],
  gradle: ['gradle', 'gradlew'],
  kotlin: ['kotlin', 'kotlinc'],
  python: ['python', 'python3', 'pip', 'pip3', 'uv', 'uvx', 'poetry', 'pytest', 'ipython', 'jupyter'],
  go: ['go'],
  rust: ['cargo', 'rustc', 'rustup'],
  ruby: ['ruby', 'bundle', 'rails', 'rake', 'gem', 'irb'],
  php: ['php', 'composer', 'artisan'],
  swift: ['swift', 'xcodebuild', 'pod'],
  dotnet: ['dotnet'],
  flutter: ['flutter', 'dart'],
  postgres: ['psql', 'pg_dump', 'pg_restore', 'pgcli'],
  mysql: ['mysql', 'mysqldump'],
  redis: ['redis-cli', 'redis-server'],
  vim: ['vi', 'vim', 'nvim'],
} as const;

/** `eye` is the viper's eye: nothing clearer to show. */
export type TabIconId = 'claude' | 'codex' | 'gemini' | 'cursor' | 'opencode' | 'aider' | 'react' | 'vue' | 'svelte' | keyof typeof TOOLS | 'eye';

const AGENT_ICONS: Record<string, TabIconId> = { 'Claude Code': 'claude', Codex: 'codex', 'Gemini CLI': 'gemini', 'Cursor Agent': 'cursor', opencode: 'opencode', Aider: 'aider' };
const TOOL_ICONS = new Map<string, TabIconId>(Object.entries(TOOLS).flatMap(([icon, bins]) => bins.map((b) => [b, icon as TabIconId] as const)));

/** The tool a command line runs: "cd web && sudo PORT=1 ./mvnw test" → maven. */
export function commandIcon(command: string | undefined): TabIconId | undefined {
  if (!command?.trim()) return undefined;
  const words = mainCommand(command).split(/\s+/);
  const bin = words.find((w) => !/^(sudo|env|time|command|exec|nohup|caffeinate)$/.test(w) && !/^\w+=/.test(w) && !w.startsWith('-'));
  const name = bin?.split('/').pop() ?? '';
  return TOOL_ICONS.get(name) ?? TOOL_ICONS.get(name.replace(/[\d.]+$/, ''));
}

export interface IconInput {
  agent?: string;
  /** The command that runs now. */
  command?: string;
  /** The kind of project the folder holds. */
  project?: TabIconId;
  /** The last command that finished. */
  lastCommand?: string;
  /** The folder is in a git repository. */
  repo?: boolean;
}

/**
 * The icon that says most about a tab, over all its panes (put the active one first: it wins a tie): an agent,
 * then the tool that runs, the kind of project, the last tool you used, git, and else the viper's eye.
 */
export function tabIcon(panes: IconInput[]): TabIconId {
  const order: ((p: IconInput) => TabIconId | undefined)[] = [
    (p) => (p.agent ? AGENT_ICONS[p.agent] : undefined),
    (p) => commandIcon(p.command),
    (p) => p.project,
    (p) => commandIcon(p.lastCommand),
    (p) => (p.repo ? 'git' : undefined),
  ];
  for (const pick of order) for (const p of panes) {
    const icon = pick(p);
    if (icon) return icon;
  }
  return 'eye';
}

/** Coding agents you can start in a new tab. `bin` is looked up on your PATH. */
export const AGENT_LAUNCHERS = [
  { bin: 'claude', name: 'Claude Code' },
  { bin: 'codex', name: 'Codex' },
  { bin: 'gemini', name: 'Gemini CLI' },
  { bin: 'cursor-agent', name: 'Cursor Agent' },
  { bin: 'opencode', name: 'opencode' },
  { bin: 'aider', name: 'Aider' },
] as const;

/** Picks an agent from a word such as "claude", "Codex" or "cursor". */
export function findAgent(word?: string): (typeof AGENT_LAUNCHERS)[number] | undefined {
  const w = word?.trim().toLowerCase();
  if (!w) return undefined;
  return AGENT_LAUNCHERS.find((a) => a.bin === w || a.name.toLowerCase() === w || a.bin.startsWith(w) || a.name.toLowerCase().startsWith(w));
}

/** Agent skill packs from GitHub ("owner/repo"), installed with the skills CLI for Claude Code, Codex and Cursor. */
export const DEFAULT_SKILL_PACKS = ['nokibuzz/speedx'];

export function isSkillPack(pack: string): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(pack);
}

/** The folder name a pack installs its main skill under (the repo name). */
export function skillPackName(pack: string): string {
  return pack.split('/').pop() ?? pack;
}

/** One command, shown and run in a new tab, so you see what it does. */
export function skillInstallCommand(packs: string[]): string {
  return packs
    .filter(isSkillPack)
    .map((p) => `npx -y skills add ${p} -g -a claude-code codex cursor -s '*' -y`)
    .join(' && ');
}
