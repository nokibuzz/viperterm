import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { previewPicture } from '../src/main/files.js';
import { mergeSettings, needsUpgrade, readSettings, writeSettings } from '../src/main/settings.js';
import { findPaths, isPicture } from '../src/shared/files.js';
import { dropZone, grid, line, paneIds, paneRects, placeBeside, prune, setRatio, splitLines, swapPanes } from '../src/shared/layout.js';
import { cpuLoad, cpuTimes, monitorShown, parseMeminfo, parseSwapUsage, parseVmStat, percent, type SystemStats } from '../src/shared/monitor.js';
import { DEFAULT_SETTINGS } from '../src/shared/types.js';
import { countClick, LESSON_CLICKS, LESSONS, pickLesson, vipiBubble, vipiMood } from '../src/shared/vipi.js';

const dir = mkdtempSync(join(tmpdir(), 'vt12-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('1.1: light by default', () => {
  it('keeps full animations off until you turn them on', () => {
    expect(DEFAULT_SETTINGS.fullAnimations).toBe(false);
    expect(mergeSettings(DEFAULT_SETTINGS, { fullAnimations: true }).fullAnimations).toBe(true);
    expect(mergeSettings(DEFAULT_SETTINGS, { fullAnimations: 'yes' as never }).fullAnimations).toBe(false);
  });
  it('has no endless animation outside the full animations setting', () => {
    const css = readFileSync(join(__dirname, '../src/renderer/styles.css'), 'utf8');
    const endless = css.split('\n').filter((l) => /animation:[^;]*\binfinite\b/.test(l));
    expect(endless.length).toBeGreaterThan(0);
    expect(endless.filter((l) => !l.startsWith("[data-motion='full']"))).toEqual([]);
  });
});

describe('0.12: tabs on one screen', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  it('arranges five tabs as three above two, in order, covering everything', () => {
    const rects = paneRects(grid(ids)!);
    expect([...rects.keys()]).toEqual(ids);
    expect([...rects.values()].map((r) => [r.x, r.y, r.w, r.h].map((n) => Math.round(n * 100)))).toEqual([[0, 0, 33, 50], [33, 0, 33, 50], [67, 0, 33, 50], [0, 50, 50, 50], [50, 50, 50, 50]]);
    for (let n = 1; n <= 12; n++) {
      const all = Array.from({ length: n }, (_, i) => String(i));
      const r = [...paneRects(grid(all)!).values()];
      expect(r).toHaveLength(n);
      expect(r.reduce((s, x) => s + x.w * x.h, 0)).toBeCloseTo(1);
    }
    expect(grid([])).toBeUndefined();
    expect([...paneRects(line(['a', 'b', 'c'], 'row')!).values()].map((r) => Math.round(r.w * 99))).toEqual([33, 33, 33]);
  });
  it('moves, adds, swaps and removes tiles', () => {
    const two = line(['a', 'b'], 'row')!;
    expect(paneIds(placeBeside(two, 'c', 'a', 'left'))).toEqual(['c', 'a', 'b']);
    expect(paneIds(placeBeside(two, 'a', 'b', 'right'))).toEqual(['b', 'a']);
    expect(paneRects(placeBeside(two, 'a', 'b', 'bottom')).get('a')).toEqual({ x: 0, y: 0.5, w: 1, h: 0.5 });
    expect(placeBeside(two, 'a', 'a', 'left')).toBe(two);
    expect(placeBeside(two, 'c', 'gone', 'left')).toBe(two);
    expect(paneIds(swapPanes(grid(ids)!, 'a', 'e'))).toEqual(['e', 'b', 'c', 'd', 'a']);
    expect(paneIds(prune(grid(ids), (id) => id !== 'b' && id !== 'd')!)).toEqual(['a', 'c', 'e']);
    expect(prune(two, () => false)).toBeUndefined();
  });
  it('drops on the nearest side; the middle swaps only tiles already on the screen', () => {
    expect([dropZone(0.1, 0.5, true), dropZone(0.9, 0.4, true), dropZone(0.5, 0.05, true), dropZone(0.4, 0.95, true)]).toEqual(['left', 'right', 'top', 'bottom']);
    expect(dropZone(0.5, 0.5, true)).toBe('swap');
    expect(dropZone(0.55, 0.5, false)).not.toBe('swap');
  });
  it('a line between tiles names the split it resizes', () => {
    const g = grid(ids)!;
    for (const l of splitLines(g)) {
      const moved = splitLines(setRatio(g, l.path, 0.3)).find((x) => x.path === l.path)!;
      expect(moved.ratio).toBe(0.3);
    }
    expect(splitLines(g)).toHaveLength(ids.length - 1);
  });
});

describe('0.12: load widget', () => {
  const stats = (cpu: number, memory: number): SystemStats => ({ cpu, memory: { used: memory, total: 100 }, disk: { used: 99, total: 100 } });
  it('shows from 80%, and leaves only when it is calm again; a full disk alone does not open it', () => {
    expect(monitorShown('auto', stats(79, 79), false)).toBe(false);
    expect(monitorShown('auto', stats(80, 10), false)).toBe(true);
    expect(monitorShown('auto', stats(10, 85), false)).toBe(true);
    expect(monitorShown('auto', stats(77, 10), true)).toBe(true);
    expect(monitorShown('auto', stats(70, 10), true)).toBe(false);
    expect(monitorShown('always', stats(1, 1), false)).toBe(true);
    expect(monitorShown('off', stats(100, 100), true)).toBe(false);
    expect(monitorShown('always', undefined, false)).toBe(false);
  });
  it('reads the processor, vm_stat, swap and /proc/meminfo', () => {
    const t = (idle: number, user: number) => cpuTimes([{ times: { idle, user, sys: 0 } }, { times: { idle, user, sys: 0 } }]);
    expect(cpuLoad(t(100, 0), t(175, 25))).toBe(25);
    expect(cpuLoad(t(1, 1), t(1, 1))).toBeUndefined();
    const vm = 'Mach Virtual Memory Statistics: (page size of 4096 bytes)\nPages free:  10.\nPages wired down:   681771.\nPages purgeable:   165534.\n"Translation faults":  17268012.\nAnonymous pages:  1557874.\nPages stored in compressor:  9.\nPages occupied by compressor:   1000.\n';
    expect(parseVmStat(vm)).toBe((1557874 - 165534 + 681771 + 1000) * 4096);
    expect(parseVmStat('')).toBeUndefined();
    expect(parseSwapUsage('total = 2048.00M  used = 512.00M  free = 1536.00M  (encrypted)')).toEqual({ used: 512 * 1024 ** 2, total: 2048 * 1024 ** 2 });
    expect(parseSwapUsage('total = 0.00M  used = 0.00M  free = 0.00M')).toBeUndefined();
    expect(parseMeminfo('MemTotal:  1000 kB\nMemFree: 1 kB\nMemAvailable:  400 kB\nSwapTotal: 0 kB\nSwapFree: 0 kB\n')).toEqual({ used: 600 * 1024, swap: undefined });
    expect(parseMeminfo('').used).toBeUndefined();
    expect(percent({ used: 1, total: 0 })).toBe(0);
  });
  it('takes only known modes', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { monitor: 'sometimes' as never }).monitor).toBe('auto');
    expect(mergeSettings(DEFAULT_SETTINGS, { monitor: 'off' }).monitor).toBe('off');
  });
});

describe('0.12: Dev Inbox is off until you turn it on', () => {
  const file = join(dir, 'settings.json');
  const saved = (s: object) => (writeFileSync(file, JSON.stringify(s)), readSettings(file));
  it('turns the old default off once, and keeps it on for those who set it up', () => {
    expect(DEFAULT_SETTINGS.devInbox.enabled).toBe(false);
    expect(saved({ settingsVersion: 3, devInbox: { enabled: true } }).devInbox.enabled).toBe(false);
    expect(saved({ settingsVersion: 3, devInbox: { enabled: true, command: 'dev-inbox' } }).devInbox.enabled).toBe(true);
    expect(saved({ settingsVersion: 4, devInbox: { enabled: true } }).devInbox.enabled).toBe(true);
  });
  it('asks for one save after the change, never over a broken file', () => {
    const s = saved({ settingsVersion: 3, devInbox: { enabled: true } });
    expect(needsUpgrade(file)).toBe(true);
    writeSettings(file, s);
    expect(needsUpgrade(file)).toBe(false);
    writeFileSync(file, '{ broken');
    expect(needsUpgrade(file)).toBe(false);
    expect(readFileSync(file, 'utf8')).toBe('{ broken');
  });
});

describe('0.12: Vipi tells when another tab is done', () => {
  const now = 10_000_000;
  const base = { now, state: { fed: 0, skin: 0 }, running: true, needsYou: false, lastActive: now };
  it('red for a finished tab, also while it rests; a tab that needs you comes first', () => {
    expect(vipiMood({ ...base, finished: true })).toBe('finished');
    expect(vipiMood({ ...base, finished: true, needsYou: true })).toBe('alert');
    expect(vipiMood({ ...base, finished: true, state: { ...base.state, clickedAt: now - 60_000 } })).toBe('finished');
  });
  it('names the tab', () => {
    expect(vipiBubble('finished', 'Vipi', { label: 'npm test', failed: false })).toBe('npm test is done →');
    expect(vipiBubble('finished', 'Vipi', { label: 'x'.repeat(50), failed: true })).toBe(`${'x'.repeat(31)}… failed →`);
  });
  it('seven quick clicks call the viper; slow ones do not', () => {
    const clicks = (gap: number) => {
      let c = { count: 0, at: 0, lesson: false };
      return Array.from({ length: LESSON_CLICKS + 1 }, (_, i) => (c = countClick(c, now + i * gap)).lesson);
    };
    expect(clicks(200).indexOf(true)).toBe(6);
    expect(clicks(200).filter(Boolean)).toHaveLength(1);
    expect(clicks(2000)).not.toContain(true);
    expect(pickLesson(LESSONS[0], () => 0)).toBe(LESSONS[1]);
  });
});

describe('0.12: pictures from a path', () => {
  const found = (text: string) => findPaths(text).map((f) => text.slice(f.start, f.end));
  it('finds picture paths with spaces, printed without quotes', () => {
    expect(found('Saved to /Users/me/My Documents/Screenshot 2027-01-01 at 10.00.05.png.')).toContain('/Users/me/My Documents/Screenshot 2027-01-01 at 10.00.05.png');
    expect(found('see ~/Documents/a b.jpg and ~/c d.heic')).toEqual(expect.arrayContaining(['~/Documents/a b.jpg', '~/c d.heic']));
    expect(findPaths('/tmp/my\\ photo.png').filter((f) => f.path === '/tmp/my photo.png').length).toBeGreaterThan(0);
    expect(found('open https://example.com/a b.png')).not.toContain('//example.com/a b.png');
    expect(found('ran /usr/bin/x on /tmp/a b.png')).toContain('/tmp/a b.png');
    expect(found('run /usr/bin/env node')).toEqual(['/usr/bin/env']);
    expect([isPicture('a.PNG'), isPicture('a.png.ts'), isPicture('a.svg')]).toEqual([true, false, true]);
  });
  it('reads a picture as a data: URL and explains what it cannot show', async () => {
    const png = join(dir, 'a b.png');
    writeFileSync(png, Buffer.from('89504e470d0a1a0a', 'hex'));
    const no = async () => Promise.reject(new Error('no'));
    expect(await previewPicture(png, no)).toEqual({ ok: true, path: png, name: 'a b.png', bytes: 8, url: 'data:image/png;base64,iVBORw0KGgo=' });
    writeFileSync(join(dir, 'x.heic'), 'x');
    expect(await previewPicture(join(dir, 'x.heic'), async () => 'data:image/png;base64,AA==')).toMatchObject({ ok: true, url: 'data:image/png;base64,AA==' });
    expect(await previewPicture(join(dir, 'x.heic'), no)).toMatchObject({ ok: false });
    expect(await previewPicture(join(dir, 'none.png'), no)).toMatchObject({ ok: false, error: 'The file is gone.' });
    expect(await previewPicture('/etc/passwd', no)).toMatchObject({ ok: false });
  });
});
