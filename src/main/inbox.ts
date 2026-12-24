import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { devInboxUpdate as updateCommand } from '../shared/links.js';
import type { InboxCandidate, InboxEvent, InboxStatus } from '../shared/types.js';

/** Commands ViperTerm calls: the stream, and the Setup and Doctor buttons. */
export const NEEDED_COMMANDS = ['events', 'wizard', 'doctor'];

export interface Probe {
  ok: boolean;
  version?: string;
  detail: string;
  path?: string;
}

/** Reads `<command> version --json`. An old Dev Inbox has no such command, nor events, wizard or doctor. */
export function judgeVersion(status: number | null, stdout: string, stderr: string): Probe {
  const line = stdout.split('\n').find((l) => l.trim().startsWith('{'));
  if (status === 0 && line) {
    try {
      const v = JSON.parse(line) as { name?: string; version?: string; commands?: string[] };
      const missing = NEEDED_COMMANDS.filter((c) => !v.commands?.includes(c));
      if (v.name === 'dev-inbox' && !missing.length) return { ok: true, version: v.version, detail: `dev-inbox ${v.version}` };
      if (v.name === 'dev-inbox') return { ok: false, version: v.version, detail: `dev-inbox ${v.version} has no ${missing.join(', ')} command` };
    } catch {
      // not JSON: fall through
    }
  }
  if (/command not found|No such file|cannot find module|ENOENT/i.test(stderr)) return { ok: false, detail: 'not found' };
  return { ok: false, detail: 'an older Dev Inbox without the version, events, wizard and doctor commands' };
}

/** Where a command's Dev Inbox lives, for the "update it" hint. */
function checkoutOf(command: string, env: NodeJS.ProcessEnv): string | undefined {
  try {
    const js = /(?:^|\s)["']?([^"'\s]+\.js)["']?/.exec(command)?.[1];
    let file = js?.replace(/^~/, homedir());
    if (!file) {
      const r = spawnSync('/bin/sh', ['-c', `command -v ${command.split(/\s+/)[0]}`], { env, encoding: 'utf8', timeout: 3000 });
      file = r.stdout.trim() || undefined;
    }
    if (!file || !existsSync(file)) return undefined;
    const real = realpathSync(file);
    return /\/dist\/[^/]+\.js$/.test(real) ? dirname(dirname(real)) : dirname(real);
  } catch {
    return undefined;
  }
}

/** Places a Dev Inbox checkout usually lives. */
export function candidateCommands(home = homedir()): string[] {
  const dirs = ['dev-inbox', 'Documents/Projects/dev-inbox', 'Projects/dev-inbox', 'src/dev-inbox', 'code/dev-inbox', 'dev/dev-inbox', 'work/dev-inbox', 'git/dev-inbox'];
  return ['dev-inbox', ...dirs.map((d) => join(home, d, 'dist', 'cli.js')).filter((f) => existsSync(f)).map((f) => `node "${f}"`)];
}

/**
 * Dev Inbox runs as its own process: `dev-inbox events --initial` streams JSON lines (cards and agent
 * sessions). ViperTerm only reads that stream; it never changes Dev Inbox state.
 */
export class InboxProcess {
  private child?: ChildProcess;
  private probes = new Set<ChildProcess>();
  private restartTimer?: NodeJS.Timeout;
  private backoff = 5000;
  private stopped = true;
  status: InboxStatus = { state: 'off' };
  command?: string;

  constructor(private opts: { shell: () => string; env: () => NodeJS.ProcessEnv; command: () => string | undefined; enabled: () => boolean; demo?: () => boolean; onEvent: (e: InboxEvent) => void; onStatus: (s: InboxStatus) => void }) {}

  /**
   * One Dev Inbox command with fixed arguments (`task add --stdin --json`), its input as JSON on stdin:
   * values from a form never reach the shell. Answers the last JSON line, or an error.
   */
  run(args: string[], input?: unknown, timeoutMs = 15_000): Promise<{ ok: boolean; [k: string]: unknown }> {
    if (!this.opts.enabled()) return Promise.resolve({ ok: false, error: 'Dev Inbox is disabled' });
    const command = this.command ?? this.resolve();
    if (!command) return Promise.resolve({ ok: false, error: 'Dev Inbox is not connected' });
    if (!args.every((a) => /^[\w.-]+$/.test(a))) return Promise.resolve({ ok: false, error: 'bad argument' });
    return new Promise((resolve) => {
      const child = spawn(this.opts.shell(), ['-lc', `exec ${command} ${args.join(' ')}`], { env: this.opts.env(), stdio: ['pipe', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      child.stdout?.on('data', (c) => (out += c));
      child.stderr?.on('data', (c) => (err = (err + c).slice(-2000)));
      const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
      child.on('error', () => resolve({ ok: false, error: 'cannot run Dev Inbox' }));
      child.on('exit', (code) => {
        clearTimeout(timer);
        const line = out.split('\n').reverse().find((l) => l.trim().startsWith('{'));
        try {
          if (line) return resolve(JSON.parse(line));
        } catch {
          // not JSON: below
        }
        resolve({ ok: code === 0, ...(code === 0 ? {} : { error: err.trim().split('\n').pop() || `exited with code ${code}` }) });
      });
      child.stdin?.end(input === undefined ? '' : JSON.stringify(input));
    });
  }

  private set(s: InboxStatus): void {
    this.status = s;
    this.opts.onStatus(s);
  }

  /** The command that runs Dev Inbox: the setting, or `dev-inbox` on the login PATH. */
  resolve(): string | undefined {
    if (!this.opts.enabled()) return undefined;
    const configured = this.opts.command()?.trim();
    if (configured) return configured;
    const r = spawnSync('/bin/sh', ['-c', 'command -v dev-inbox'], { env: this.opts.env(), encoding: 'utf8', timeout: 3000 });
    return r.status === 0 && r.stdout.trim() ? 'dev-inbox' : undefined;
  }

  /** Runs `<command> version --json` in the login shell. */
  private probe(command: string): Promise<Probe> {
    return new Promise((resolve) => {
      const child = spawn(this.opts.shell(), ['-lc', `${command} version --json`], { env: this.opts.env(), stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      child.stdout?.on('data', (c) => (out += c));
      child.stderr?.on('data', (c) => (err += c));
      this.probes.add(child);
      const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
      child.once('close', () => {
        clearTimeout(timer);
        this.probes.delete(child);
      });
      child.on('error', () => resolve({ ok: false, detail: 'cannot run' }));
      child.on('exit', (code) => {
        clearTimeout(timer);
        if (!this.probes.has(child)) return resolve({ ok: false, detail: 'cancelled' });
        const p = judgeVersion(code, out, err);
        resolve(p.ok ? p : { ...p, path: checkoutOf(command, this.opts.env()) });
      });
    });
  }

  /** Every Dev Inbox found on this Mac, each checked with `version --json`. */
  async find(): Promise<InboxCandidate[]> {
    if (!this.opts.enabled()) return [];
    const list = candidateCommands(this.opts.env().HOME || homedir());
    const probes = await Promise.all(list.map((c) => this.probe(c)));
    return list.map((command, i) => ({ command, ok: probes[i].ok, version: probes[i].version, detail: probes[i].ok ? probes[i].detail : probes[i].path ? `${probes[i].detail} · ${probes[i].path}` : probes[i].detail })).filter((c) => c.detail !== 'not found');
  }

  start(): void {
    this.stopped = false;
    clearTimeout(this.restartTimer);
    if (!this.opts.enabled()) return this.set({ state: 'off' });
    const command = this.resolve();
    this.command = command;
    if (!command) {
      return this.set({ state: 'missing', detail: 'dev-inbox is not on your PATH. Use "Find Dev Inbox", or install it.' });
    }
    this.set({ state: 'starting', command });
    const gen = ++this.generation;
    void this.probe(command).then((p) => {
      if (gen !== this.generation || this.stopped) return;
      if (!p.ok) {
        const fix = p.path ? `Update it (Update button below, or in a tab): ${updateCommand(p.path.replace(homedir(), '~'))}` : 'Install the current Dev Inbox, or pick another one with "Find Dev Inbox".';
        return this.set({ state: 'incompatible', command, path: p.path, detail: `${p.detail}. ${fix}` });
      }
      this.version = p.version;
      this.stream(command);
    });
  }

  private generation = 0;
  version?: string;

  private stream(command: string): void {
    // Through the login shell, so a command such as "node ~/x/dev-inbox/dist/cli.js" works as typed.
    // --demo only when you asked for it in the Guide; otherwise an unconfigured Dev Inbox stays empty.
    const child = spawn(this.opts.shell(), ['-lc', `exec ${command} events --initial${this.opts.demo?.() ? ' --demo' : ''}`], { env: this.opts.env(), stdio: ['ignore', 'pipe', 'pipe'] });
    this.child = child;
    let rest = '';
    let errText = '';
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      if (this.child !== child) return;
      rest += chunk;
      const lines = rest.split('\n');
      rest = lines.pop() ?? '';
      for (const line of lines) {
        const e = parseEvent(line);
        if (!e) continue;
        // Running means a valid event arrived (the stream starts with "ready"), not just any output.
        if (this.status.state !== 'running') {
          this.backoff = 5000;
          this.set({ state: 'running', command, version: e.type === 'ready' ? e.version : this.version });
        }
        this.opts.onEvent(e);
      }
    });
    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      errText = (errText + chunk).slice(-2000);
    });
    child.on('exit', (code) => {
      if (this.child !== child) return;
      this.child = undefined;
      if (this.stopped) return;
      const detail = errText.trim().split('\n').slice(-3).join(' ') || `exited with code ${code}`;
      this.set({ state: 'error', command, detail });
      this.restartTimer = setTimeout(() => this.start(), this.backoff);
      this.backoff = Math.min(this.backoff * 2, 120_000);
    });
  }

  stop(): void {
    this.stopped = true;
    this.command = undefined;
    this.version = undefined;
    for (const probe of this.probes) probe.kill('SIGTERM');
    this.probes.clear();
    this.generation++;
    clearTimeout(this.restartTimer);
    const c = this.child;
    this.child = undefined;
    c?.kill('SIGTERM');
  }

  restart(): void {
    this.stop();
    this.backoff = 5000;
    this.start();
  }
}

const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const BUCKETS = new Set(['now', 'today', 'digest']);

/** One line of `events`: only the event types ViperTerm understands, with their required fields. Anything else is ignored. */
export function parseEvent(line: string): InboxEvent | undefined {
  const text = line.trim();
  if (!text.startsWith('{')) return undefined;
  let e: Record<string, unknown>;
  try {
    e = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return undefined;
  }
  if (!e || typeof e !== 'object' || !str(e.id)) return undefined;
  switch (e.type) {
    case 'session':
      return str(e.tool) && str(e.where) && str(e.state) ? (e as InboxEvent) : undefined;
    case 'session.end':
    case 'card.removed':
      return e as InboxEvent;
    case 'card.added':
    case 'card.changed':
      return str(e.title) && typeof e.bucket === 'string' && BUCKETS.has(e.bucket) ? (e as InboxEvent) : undefined;
    case 'ready':
      return str(e.version) && typeof e.protocol === 'number' ? (e as InboxEvent) : undefined;
    case 'source':
      return typeof e.ok === 'boolean' ? (e as InboxEvent) : undefined;
    default:
      return undefined;
  }
}
