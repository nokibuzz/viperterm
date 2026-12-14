import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import type { InboxEvent, InboxStatus } from '../shared/types.js';

/**
 * Dev Inbox runs as its own process: `dev-inbox events --initial` streams JSON lines (cards and agent
 * sessions). ViperTerm only reads that stream; it never changes Dev Inbox state.
 */
export class InboxProcess {
  private child?: ChildProcess;
  private restartTimer?: NodeJS.Timeout;
  private backoff = 5000;
  private stopped = true;
  status: InboxStatus = { state: 'off' };
  command?: string;

  constructor(private opts: { shell: () => string; env: () => NodeJS.ProcessEnv; command: () => string | undefined; enabled: () => boolean; onEvent: (e: InboxEvent) => void; onStatus: (s: InboxStatus) => void }) {}

  private set(s: InboxStatus): void {
    this.status = s;
    this.opts.onStatus(s);
  }

  /** The command that runs Dev Inbox: the setting, or `dev-inbox` on the login PATH. */
  resolve(): string | undefined {
    const configured = this.opts.command()?.trim();
    if (configured) return configured;
    const r = spawnSync('/bin/sh', ['-c', 'command -v dev-inbox'], { env: this.opts.env(), encoding: 'utf8', timeout: 3000 });
    return r.status === 0 && r.stdout.trim() ? 'dev-inbox' : undefined;
  }

  start(): void {
    this.stopped = false;
    clearTimeout(this.restartTimer);
    if (!this.opts.enabled()) return this.set({ state: 'off' });
    const command = this.resolve();
    this.command = command;
    if (!command) {
      return this.set({ state: 'missing', detail: 'dev-inbox is not on your PATH. Install it, or set "devInbox.command" in settings.' });
    }
    this.set({ state: 'starting', command });
    // Through the login shell, so a command such as "node ~/x/dev-inbox/dist/cli.js" works as typed.
    const child = spawn(this.opts.shell(), ['-lc', `exec ${command} events --initial`], { env: this.opts.env(), stdio: ['ignore', 'pipe', 'pipe'] });
    this.child = child;
    let rest = '';
    let errText = '';
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      if (this.status.state !== 'running') this.set({ state: 'running', command });
      this.backoff = 5000;
      rest += chunk;
      const lines = rest.split('\n');
      rest = lines.pop() ?? '';
      for (const line of lines) {
        const e = parseEvent(line);
        if (e) this.opts.onEvent(e);
      }
    });
    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      errText = (errText + chunk).slice(-2000);
    });
    // The stream sends nothing while nothing changes: once it is up and quiet, it counts as running.
    const quiet = setTimeout(() => {
      if (this.child === child && this.status.state === 'starting') this.set({ state: 'running', command });
    }, 4000);
    child.on('exit', (code) => {
      clearTimeout(quiet);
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

export function parseEvent(line: string): InboxEvent | undefined {
  const text = line.trim();
  if (!text.startsWith('{')) return undefined;
  try {
    const e = JSON.parse(text) as InboxEvent;
    return typeof e?.type === 'string' && typeof (e as { id?: unknown }).id === 'string' ? e : undefined;
  } catch {
    return undefined;
  }
}
