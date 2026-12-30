import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import type { WebContents } from 'electron';
import * as pty from 'node-pty';
import type { PtyCreate, PtyForeground } from '../shared/types.js';
import { shellLaunch } from './shell.js';

interface Entry {
  proc: pty.IPty;
  owner: WebContents;
  tty?: string;
  buffer: string;
  nonce: string;
  timer?: NodeJS.Timeout;
}

/** Terminal processes, one per pane. Output is batched (a few ms) so a busy program does not flood IPC. */
export class PtyManager {
  private ptys = new Map<string, Entry>();
  private poller?: NodeJS.Timeout;

  constructor(private opts: { shell: () => string; integrationDir: string; integration: () => boolean; env: () => NodeJS.ProcessEnv; extraEnv: () => Record<string, string>; version: string }) {}

  create(owner: WebContents, req: PtyCreate): { ok: true; nonce: string } | { ok: false; error: string } {
    const existing = this.ptys.get(req.id);
    if (existing) return { ok: true, nonce: existing.nonce };
    // A secret per shell: the `vt` command sends it, so output from a file you `cat` cannot trigger actions.
    const nonce = randomBytes(12).toString('hex');
    const env = this.opts.env();
    const shell = this.opts.shell();
    const launch = shellLaunch(shell, this.opts.integrationDir, this.opts.integration(), env);
    const cwd = req.cwd && existsSync(req.cwd) ? req.cwd : env.HOME || homedir();
    try {
      const proc = pty.spawn(launch.file, launch.args, {
        name: 'xterm-256color',
        cols: Math.max(2, req.cols),
        rows: Math.max(2, req.rows),
        cwd,
        env: { ...env, ...this.opts.extraEnv(), ...launch.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'ViperTerm', TERM_PROGRAM_VERSION: this.opts.version, VIPERTERM: '1', VIPERTERM_NONCE: nonce } as Record<string, string>,
      });
      const entry: Entry = { proc, owner, tty: (proc as unknown as { _pty?: string })._pty, buffer: '', nonce };
      this.ptys.set(req.id, entry);
      proc.onData((data) => {
        entry.buffer += data;
        if (entry.buffer.length > 256 * 1024) return this.flush(req.id);
        entry.timer ??= setTimeout(() => this.flush(req.id), 4);
      });
      proc.onExit(({ exitCode }) => {
        this.flush(req.id);
        this.ptys.delete(req.id);
        if (!owner.isDestroyed()) owner.send('pty:exit', req.id, exitCode);
      });
      this.startPolling();
      return { ok: true, nonce };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  private flush(id: string): void {
    const e = this.ptys.get(id);
    if (!e) return;
    clearTimeout(e.timer);
    e.timer = undefined;
    if (!e.buffer) return;
    const data = e.buffer;
    e.buffer = '';
    if (!e.owner.isDestroyed()) e.owner.send('pty:data', id, data);
  }

  write(id: string, data: string): void {
    this.ptys.get(id)?.proc.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    try {
      this.ptys.get(id)?.proc.resize(Math.max(2, cols), Math.max(2, rows));
    } catch {
      // the process may have just exited
    }
  }

  kill(id: string): void {
    const e = this.ptys.get(id);
    if (!e) return;
    this.ptys.delete(id);
    try {
      e.proc.kill();
    } catch {
      // already gone
    }
  }

  killOwnedBy(owner: WebContents): void {
    for (const [id, e] of this.ptys) if (e.owner === owner) this.kill(id);
  }

  killAll(): void {
    for (const id of [...this.ptys.keys()]) this.kill(id);
  }

  /** Every 1.5 s: the foreground command of each pane (one `ps` call for all of them). */
  private startPolling(): void {
    if (this.poller) return;
    this.poller = setInterval(() => void this.poll(), 1500);
  }

  private poll(): void {
    const ttys = [...this.ptys.entries()].filter(([, e]) => e.tty).map(([id, e]) => ({ id, tty: e.tty!.replace('/dev/', ''), owner: e.owner }));
    if (!ttys.length) {
      clearInterval(this.poller);
      this.poller = undefined;
      return;
    }
    execFile('ps', ['-o', 'tty=,stat=,pid=,command=', '-t', ttys.map((t) => t.tty).join(',')], { timeout: 3000 }, (err, stdout) => {
      if (err && !stdout) return;
      const fg = foregroundByTty(stdout);
      const byOwner = new Map<WebContents, PtyForeground[]>();
      for (const t of ttys) {
        const list = byOwner.get(t.owner) ?? [];
        const all = fg.get(t.tty) ?? [];
        list.push({ id: t.id, command: all[0] ?? '', all });
        byOwner.set(t.owner, list);
      }
      for (const [owner, list] of byOwner) if (!owner.isDestroyed()) owner.send('pty:foreground', list);
    });
  }
}

/**
 * `ps -o tty=,stat=,pid=,command=` → tty → foreground (`+`) commands, oldest first. The oldest is what you
 * started (`npm test`, `claude`); the rest are its children (an agent's `git status`).
 */
export function foregroundByTty(out: string): Map<string, string[]> {
  const rows = new Map<string, { pid: number; command: string }[]>();
  for (const line of out.split('\n')) {
    const m = /^\s*(\S+)\s+(\S+)\s+(\d+)\s+(.*)$/.exec(line);
    if (!m) continue;
    const [, tty, stat, pid, command] = m;
    if (!stat.includes('+')) continue;
    // macOS prints "s001" or "ttys001"; Linux prints "pts/1".
    const key = /^(tty|pts\/)/.test(tty) ? tty : `tty${tty}`;
    const list = rows.get(key) ?? [];
    list.push({ pid: Number(pid), command });
    rows.set(key, list);
  }
  return new Map([...rows].map(([k, v]) => [k, v.sort((a, b) => a.pid - b.pid).map((x) => x.command)]));
}
