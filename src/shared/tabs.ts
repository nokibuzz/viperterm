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

export type TabIconId = 'claude' | 'codex' | 'gemini' | 'cursor' | 'opencode' | 'aider' | 'command' | 'shell';

const AGENT_ICONS: Record<string, TabIconId> = { 'Claude Code': 'claude', Codex: 'codex', 'Gemini CLI': 'gemini', 'Cursor Agent': 'cursor', opencode: 'opencode', Aider: 'aider' };

/** The icon follows what runs in the tab, also when you gave the tab your own name. */
export function tabIcon(i: Pick<TabInput, 'agent' | 'command'>): TabIconId {
  if (i.agent) return AGENT_ICONS[i.agent] ?? 'command';
  return i.command?.trim() ? 'command' : 'shell';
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
