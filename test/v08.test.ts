import { describe, expect, it } from 'vitest';
import { normalizeVipi } from '../src/main/settings.js';
import { afterCommand, commandKey, DEFAULT_VIPI, SKINS, SLEEP_MS, vipiBubble, vipiEvent, vipiLength, vipiMood, type VipiState } from '../src/shared/vipi.js';

const fresh: VipiState = { fed: 0, skin: 0 };
const mood = (over: Partial<Parameters<typeof vipiMood>[0]>) => vipiMood({ now: 10_000_000, state: fresh, running: false, needsYou: false, lastActive: 10_000_000, ...over });

describe('0.8: Vipi on the status line', () => {
  it('grows when the number of passed commands doubles, up to 12 segments', () => {
    expect(vipiLength(0)).toBe(4);
    expect(vipiLength(1)).toBe(5);
    expect(vipiLength(3)).toBe(6);
    expect(vipiLength(7)).toBe(7);
    expect(vipiLength(1_000_000)).toBe(12);
  });

  it('eats a passing command, hisses at a failing one, sheds its skin after a deploy', () => {
    const a = vipiEvent(fresh, 'pass', 1000);
    expect(a).toMatchObject({ fed: 1, skin: 0, lastEvent: 'eat' });
    const b = vipiEvent(a, 'fail', 2000);
    expect(b).toMatchObject({ fed: 1, lastEvent: 'hiss' });
    const c = vipiEvent(b, 'deploy', 3000);
    expect(c).toMatchObject({ fed: 2, skin: 1, lastEvent: 'shed' });
    let s = c;
    for (let i = 0; i < SKINS.length; i++) s = vipiEvent(s, 'deploy', 4000);
    expect(s.skin).toBe(1);
  });

  it('picks its mood: someone needs you first, then a reaction, then work, sleep or idle', () => {
    const now = 10_000_000;
    expect(mood({ needsYou: true, running: true })).toBe('alert');
    expect(mood({ state: { ...fresh, lastEvent: 'hiss', lastEventAt: now - 500 }, running: true })).toBe('hiss');
    expect(mood({ state: { ...fresh, lastEvent: 'eat', lastEventAt: now - 5000 }, running: true })).toBe('crawl');
    expect(mood({ lastActive: now - SLEEP_MS - 1 })).toBe('sleep');
    expect(mood({})).toBe('idle');
  });

  it('rests after a click and silently spins after exactly 15 minutes, even if idle', () => {
    const clickedAt = 10_000_000;
    const deadline = clickedAt + 15 * 60_000;
    const state = { ...fresh, clickedAt };
    expect(mood({ state, running: true })).toBe('yum');
    expect(mood({ state, now: clickedAt + 2000, needsYou: true })).toBe('content');
    expect(vipiBubble('content', 'Vipi')).toBeUndefined();
    const busy = vipiEvent(state, 'fail', deadline - 1);
    expect(mood({ state: busy, now: deadline - 1, running: true })).toBe('content');
    expect(mood({ state: busy, now: deadline })).toBe('crawl');
    expect(mood({ state: busy, now: deadline + 5000, running: true })).toBe('crawl');
    expect(mood({ state: { ...busy, clickedAt: deadline - 5000 }, now: deadline })).toBe('content');
    expect(mood({ state: vipiEvent(state, 'pass', deadline + 1), now: deadline + 2 })).toBe('eat');
  });

  it('says something above its head', () => {
    expect(vipiBubble('alert', 'Mamba')).toBe('Mamba: someone needs you →');
    expect(vipiBubble('crawl', 'Vipi')).toBeUndefined();
  });

  it('keeps settings sane: a short name and a celebration threshold in range', () => {
    expect(normalizeVipi({})).toEqual(DEFAULT_VIPI);
    expect(normalizeVipi({ name: '  Nagini the very long viper name  ', celebrateAfterSeconds: -5, enabled: false })).toEqual({ ...DEFAULT_VIPI, name: 'Nagini the very long', celebrateAfterSeconds: 0, enabled: false });
    expect(normalizeVipi({ name: '\u0007', celebrate: 'yes' as never }).name).toBe('Vipi');
  });
});

describe('0.8: celebrate a long command that passes after failing', () => {
  it('treats the same command typed differently as one', () => {
    expect(commandKey('cd api && npm   test')).toBe('npm test');
  });

  it('celebrates the pass after failures, with the number of tries', () => {
    let t: Record<string, number> = {};
    t = afterCommand(t, { text: './mvnw verify', exit: 1, seconds: 90 }, 60).tries;
    t = afterCommand(t, { text: './mvnw verify', exit: 2, seconds: 80 }, 60).tries;
    const r = afterCommand(t, { text: './mvnw verify', exit: 0, seconds: 75 }, 60);
    expect(r.celebrate).toEqual({ command: './mvnw verify', attempts: 3 });
    expect(r.tries).toEqual({});
  });

  it('does not celebrate a quick pass, a first pass or a Ctrl+C', () => {
    let t = afterCommand({}, { text: 'npm test', exit: 1, seconds: 5 }, 60).tries;
    expect(afterCommand(t, { text: 'npm test', exit: 0, seconds: 10 }, 60).celebrate).toBeUndefined();
    expect(afterCommand({}, { text: 'npm test', exit: 0, seconds: 300 }, 60).celebrate).toBeUndefined();
    t = afterCommand({}, { text: 'npm test', exit: 130, seconds: 100 }, 60).tries;
    expect(t).toEqual({});
  });
});
