/** Pure helpers for the escape sequences the shell snippet and coding agents send. */

/** OSC 7 `file://host/path` → path. Undefined when it is not a file URL. */
export function parseOsc7(data: string): string | undefined {
  const m = /^file:\/\/[^/]*(\/.*)$/.exec(data);
  if (!m) return undefined;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

/** OSC 133 `A`, `B`, `C`, `D;<exit>` → the mark and, for D, the exit code. */
export function parseOsc133(data: string): { mark: 'A' | 'B' | 'C' | 'D'; exit?: number } | undefined {
  const [mark, arg] = data.split(';');
  if (mark !== 'A' && mark !== 'B' && mark !== 'C' && mark !== 'D') return undefined;
  if (mark !== 'D') return { mark };
  const exit = arg === undefined || arg === '' ? undefined : Number(arg);
  return { mark, exit: Number.isFinite(exit) ? exit : undefined };
}

const fromBase64 = (b64: string) => {
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/**
 * ViperTerm's own OSC 7701:
 * - `cmd;<base64>`: the command line about to run (from the shell integration);
 * - `vt;<nonce>;<base64 of args, one per line>`: the `vt` shell command. The nonce is a secret of this
 *   shell, so a file you `cat` cannot trigger actions.
 */
export const VIPER_OSC = 7701;
export type ViperOsc = { cmd: string } | { vt: string[]; nonce: string };
export function parseViperOsc(data: string): ViperOsc | undefined {
  try {
    if (data.startsWith('cmd;')) return { cmd: fromBase64(data.slice(4)).trim() };
    if (data.startsWith('vt;')) {
      const [, nonce, b64 = ''] = data.split(';');
      const args = fromBase64(b64).split('\n').filter((a, i, all) => a !== '' || i < all.length - 1);
      return { vt: args, nonce: nonce ?? '' };
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * A desktop notification from a program: OSC 9 `<text>` (iTerm2 style, used by Codex and Claude Code)
 * or OSC 777 `notify;<title>;<body>`. OSC 9;4 is a progress report (ConEmu), not a notification.
 */
export function parseNotify(ident: 9 | 777, data: string): { title?: string; body: string } | undefined {
  if (ident === 9) {
    if (/^4;/.test(data) || !data.trim()) return undefined;
    return { body: data };
  }
  const [kind, title, ...rest] = data.split(';');
  if (kind !== 'notify') return undefined;
  return { title, body: rest.join(';') };
}

/** Coding agents that show as an agent on a tab. Matched on the command line of the foreground process. */
const AGENTS: [RegExp, string][] = [
  [/(^|\/)claude(\s|$)/, 'Claude Code'],
  [/(^|\/)codex(\s|$)/, 'Codex'],
  [/(^|\/)(gemini)(\s|$)/, 'Gemini CLI'],
  [/(^|\/)aider(\s|$)/, 'Aider'],
  [/(^|\/)opencode(\s|$)/, 'opencode'],
  [/(^|\/)cursor-agent(\s|$)/, 'Cursor Agent'],
];
export function agentOf(command: string | undefined): string | undefined {
  if (!command) return undefined;
  for (const [re, name] of AGENTS) if (re.test(command)) return name;
  return undefined;
}

/** Dev Inbox tool ids (`claude`, `codex`) → the agent names above. */
export function agentMatchesTool(agent: string | undefined, tool: string): boolean {
  if (!agent) return false;
  const t = tool.toLowerCase();
  return (t.includes('claude') && agent === 'Claude Code') || (t.includes('codex') && agent === 'Codex') || agent.toLowerCase().startsWith(t);
}

const SHELLS = new Set(['zsh', 'bash', 'fish', 'sh', 'dash', 'ksh', 'tcsh', 'nu', 'login']);
/** Short name of a foreground command line: `/usr/bin/vim x` → `vim`, `-zsh` → `zsh`. */
export function commandName(command: string | undefined): string | undefined {
  if (!command) return undefined;
  const first = command.trim().split(/\s+/)[0] ?? '';
  return first.replace(/^-/, '').split('/').pop() || undefined;
}
export function isShell(command: string | undefined): boolean {
  const name = commandName(command);
  return !name || SHELLS.has(name);
}

/** Text typed in the URL bar → a URL to load. Only http(s); anything else becomes a search. */
export function normalizeUrl(input: string): string {
  const text = input.trim();
  if (/^https?:\/\//i.test(text)) return text;
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/.*)?$/i.test(text)) return `http://${text}`;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(text)) return `https://${text}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(text)}`;
}

/** Lines of a zsh or bash history file → commands, newest last. Handles zsh's `: 1700000000:0;cmd` form. */
export function parseHistory(text: string): string[] {
  const out: string[] = [];
  let pending = '';
  for (const raw of text.split('\n')) {
    const line = pending + raw;
    if (line.endsWith('\\')) {
      pending = `${line.slice(0, -1)}\n`;
      continue;
    }
    pending = '';
    const cmd = line.replace(/^: \d+:\d+;/, '').trim();
    if (cmd && !cmd.startsWith('#')) out.push(cmd);
  }
  return out;
}

/** Newest first, without duplicates. */
export function dedupeNewestFirst(commands: string[], limit = 2000): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = commands.length - 1; i >= 0 && out.length < limit; i--) {
    const c = commands[i];
    if (!seen.has(c)) {
      seen.add(c);
      out.push(c);
    }
  }
  return out;
}

/** Subsequence match score for the palette: lower is better, undefined is no match. */
export function fuzzyScore(query: string, text: string): number | undefined {
  const q = query.toLowerCase().trim();
  if (!q) return 0;
  const t = text.toLowerCase();
  const direct = t.indexOf(q);
  if (direct >= 0) return direct;
  let ti = 0;
  let gaps = 0;
  for (const ch of q) {
    const at = t.indexOf(ch, ti);
    if (at < 0) return undefined;
    gaps += at - ti;
    ti = at + 1;
  }
  return 100 + gaps;
}
