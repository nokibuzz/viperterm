import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, createWriteStream, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { promisify } from 'node:util';
import { compareVersions, parseRelease, type Release, type UpdateState } from '../shared/update.js';

const run = promisify(execFile);

/**
 * Runs after ViperTerm quits: swaps the app and opens it. The old app comes back if the swap fails.
 * $1 pid to wait for, $2 new app, $3 installed app, $4 the update's temporary folder.
 */
export const SWAP_SCRIPT = `
i=0
while kill -0 "$1" 2>/dev/null; do i=$((i+1)); [ $i -gt 300 ] && exit 1; sleep 0.2; done
if mv "$3" "$4/previous.app"; then
  if mv "$2" "$3"; then
    xattr -dr com.apple.quarantine "$3" 2>/dev/null
    rm -rf "$4"
  else
    rm -rf "$3"
    mv "$4/previous.app" "$3"
  fi
fi
open "$3"
`;

/** The .app bundle an executable belongs to. */
export function bundleOf(exe: string): string | undefined {
  return /^(.*\.app)\/Contents\/MacOS\/[^/]+$/.exec(exe)?.[1];
}

/** Checks GitHub for a newer release, downloads and verifies it, and swaps the app when you restart. */
export class Updater {
  state: UpdateState;
  private release?: Release;
  private stage?: string;
  private busy = false;

  constructor(
    private readonly o: {
      version: string;
      feed: string;
      exe: string;
      packaged: boolean;
      fetch: (url: string, init?: { headers?: Record<string, string> }) => Promise<Response>;
      changed: (s: UpdateState) => void;
      quit: () => void;
    },
  ) {
    this.state = { current: o.version, status: 'idle' };
  }

  private set(s: Partial<UpdateState>): UpdateState {
    this.state = { ...this.state, error: undefined, progress: undefined, ...s };
    this.o.changed(this.state);
    return this.state;
  }

  /** `quiet`: the automatic check. It says nothing when you are offline. */
  async check(quiet = false): Promise<UpdateState> {
    if (this.busy || this.state.status === 'ready' || this.state.status === 'installing') return this.state;
    this.busy = true;
    const before = this.state;
    if (!quiet) this.set({ status: 'checking' });
    try {
      const r = await this.o.fetch(this.o.feed, { headers: { accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
      const release = parseRelease(await r.json());
      if (!release) throw new Error('The latest release has no build ViperTerm can verify');
      this.release = release;
      return this.set({ latest: release.version, status: compareVersions(release.version, this.o.version) > 0 ? 'available' : 'latest' });
    } catch (err) {
      if (quiet) return (this.state = before);
      return this.set({ status: 'error', error: `Could not check for updates: ${message(err)}` });
    } finally {
      this.busy = false;
    }
  }

  async download(): Promise<UpdateState> {
    const release = this.release;
    if (this.busy || !release || compareVersions(release.version, this.o.version) <= 0 || this.state.status === 'ready' || this.state.status === 'installing') return this.state;
    const blocked = this.blocked();
    if (blocked) return this.set({ status: 'error', error: blocked });
    this.busy = true;
    this.set({ status: 'downloading', progress: 0 });
    const stage = (this.stage = mkdtempSync(join(tmpdir(), 'viperterm-update-')));
    try {
      const zip = join(stage, 'viperterm.zip');
      const r = await this.o.fetch(release.url);
      if (!r.ok || !r.body) throw new Error(`GitHub answered ${r.status}`);
      const hash = createHash('sha256');
      let got = 0;
      const meter = new Transform({
        transform: (chunk: Buffer, _enc, done) => {
          hash.update(chunk);
          got += chunk.length;
          const progress = release.size ? Math.min(100, Math.floor((got / release.size) * 100)) : 0;
          if (progress !== this.state.progress) this.set({ status: 'downloading', progress });
          done(null, chunk);
        },
      });
      await pipeline(Readable.fromWeb(r.body as ReadableStream), meter, createWriteStream(zip));
      if (hash.digest('hex') !== release.sha256) throw new Error('the download does not match its checksum');
      await run('/usr/bin/ditto', ['-x', '-k', zip, stage]);
      rmSync(zip);
      const app = join(stage, 'ViperTerm.app');
      const { stdout } = await run('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', join(app, 'Contents', 'Info.plist')]);
      if (stdout.trim() !== release.version) throw new Error('the download is another version');
      await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
      return this.set({ status: 'ready' });
    } catch (err) {
      this.cleanup();
      return this.set({ status: 'error', error: `Update failed: ${message(err)}` });
    } finally {
      this.busy = false;
    }
  }

  /** Quits; a small script waits for that, swaps the app and opens it again. */
  install(): void {
    const app = bundleOf(this.o.exe);
    if (this.state.status !== 'ready' || !this.stage || !app) return;
    this.set({ status: 'installing' });
    spawn('/bin/sh', ['-c', SWAP_SCRIPT, 'viperterm-update', String(process.pid), join(this.stage, 'ViperTerm.app'), app, this.stage], { detached: true, stdio: 'ignore' }).unref();
    this.o.quit();
  }

  /** Drops a download you did not install. */
  cleanup(): void {
    if (this.stage && this.state.status !== 'installing') rmSync(this.stage, { recursive: true, force: true });
    if (this.state.status !== 'installing') this.stage = undefined;
  }

  private blocked(): string | undefined {
    const app = bundleOf(this.o.exe);
    // A Linux install has no .app bundle to swap.
    if (this.o.packaged && !app && process.platform === 'linux') return 'On Linux, update with the install command from the README.';
    if (!this.o.packaged || !app) return 'This ViperTerm runs from source: update it with git pull.';
    if (app.includes('/AppTranslocation/')) return 'Move ViperTerm to Applications first, then update.';
    try {
      accessSync(dirname(app), constants.W_OK);
    } catch {
      return `ViperTerm cannot write to ${dirname(app)}: update with the install script.`;
    }
    return undefined;
  }
}

const message = (err: unknown) => (err instanceof Error ? err.message.split('\n')[0] : String(err));
