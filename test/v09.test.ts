import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundleOf, SWAP_SCRIPT, Updater } from '../src/main/updater.js';
import { compareVersions, parseRelease } from '../src/shared/update.js';
import { NEWS, newsSince, welcomeFor } from '../src/shared/welcome.js';

const asset = (v: string, extra = {}) => ({ browser_download_url: `https://github.com/nokibuzz/viperterm/releases/download/v${v}/ViperTerm-${v}-universal.zip`, digest: `sha256:${'a'.repeat(64)}`, size: 10, ...extra });

describe('welcome', () => {
  it('shows the tour only on a first install, until it is closed', () => {
    expect(welcomeFor(undefined, false, '0.9.0')).toEqual({ kind: 'tour' });
    expect(welcomeFor({ version: '0.9.0', tour: 'pending' }, true, '0.9.0')).toEqual({ kind: 'tour' });
    expect(welcomeFor({ version: '0.9.0' }, true, '0.9.0')).toBeUndefined();
  });
  it('shows only the news after an update, also from versions without state.json', () => {
    expect(welcomeFor(undefined, true, '0.9.0')).toEqual({ kind: 'news', from: '0.8.2' });
    expect(welcomeFor({ version: '1.0.0' }, true, '0.9.0')).toBeUndefined();
    const all = ['0.11.0', '0.10.0', '0.9.0'].map((version) => ({ version, items: [] }));
    expect(newsSince('0.9.0', '0.10.0', all).map((n) => n.version)).toEqual(['0.10.0']);
  });
  it('has news for this version', () => {
    expect(NEWS[0].version).toBe(JSON.parse(readFileSync('package.json', 'utf8')).version);
  });
});

describe('updates', () => {
  it('compares versions by number', () => {
    expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareVersions('0.9.0', '0.9.0')).toBe(0);
  });
  it('takes only a universal zip of this repo with a checksum', () => {
    expect(parseRelease({ tag_name: 'v1.2.3', assets: [asset('1.2.3')] })?.version).toBe('1.2.3');
    expect(parseRelease({ tag_name: 'v1.2.3', assets: [asset('1.2.3', { digest: null })] })).toBeUndefined();
    expect(parseRelease({ tag_name: 'v1.2.3', assets: [asset('1.2.3', { browser_download_url: 'https://evil.example/ViperTerm-1.2.3-universal.zip' })] })).toBeUndefined();
    expect(parseRelease({ message: 'rate limit' })).toBeUndefined();
  });
  it('refuses a download that does not match the checksum, and never installs it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'vt-'));
    let quit = false;
    const u = new Updater({
      version: '1.0.0', feed: 'feed', exe: join(dir, 'ViperTerm.app/Contents/MacOS/ViperTerm'), packaged: true,
      fetch: async (url) => (url === 'feed' ? Response.json({ tag_name: 'v1.2.3', assets: [asset('1.2.3')] }) : new Response('tampered')),
      changed: () => {}, quit: () => { quit = true; },
    });
    expect((await u.check()).status).toBe('available');
    const s = await u.download();
    expect(s.status).toBe('error');
    expect(s.error).toContain('checksum');
    u.install();
    expect(quit).toBe(false);
  });
  it('finds the app bundle', () => {
    expect(bundleOf('/Applications/ViperTerm.app/Contents/MacOS/ViperTerm')).toBe('/Applications/ViperTerm.app');
    expect(bundleOf('/usr/bin/electron')).toBeUndefined();
  });
  it('swaps the app, and keeps the old one when the new one is missing', () => {
    const swap = (withNew: boolean) => {
      const dir = mkdtempSync(join(tmpdir(), 'vt swap-'));
      const [stage, dest, bin] = [join(dir, 'stage'), join(dir, 'ViperTerm.app'), join(dir, 'bin')];
      for (const d of [stage, dest, bin]) mkdirSync(d);
      writeFileSync(join(dest, 'v'), 'old');
      if (withNew) {
        mkdirSync(join(stage, 'ViperTerm.app'));
        writeFileSync(join(stage, 'ViperTerm.app', 'v'), 'new');
      }
      writeFileSync(join(bin, 'open'), `#!/bin/sh\necho "$1" > "${dir}/opened"\n`, { mode: 0o755 });
      const gone = spawnSync('/usr/bin/true').pid;
      execFileSync('/bin/sh', ['-c', SWAP_SCRIPT, 'x', String(gone), join(stage, 'ViperTerm.app'), dest, stage], { env: { ...process.env, PATH: `${bin}:/usr/bin:/bin` }, stdio: 'ignore' });
      return { v: readFileSync(join(dest, 'v'), 'utf8'), opened: readFileSync(join(dir, 'opened'), 'utf8').trim() === dest, stage: existsSync(stage) };
    };
    expect(swap(true)).toEqual({ v: 'new', opened: true, stage: false });
    expect(swap(false)).toMatchObject({ v: 'old', opened: true });
  });
});
