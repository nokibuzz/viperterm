/**
 * Vipi, the viper that lives on the status line, and the celebration when a long command goes green after
 * failing. Pure functions, tested in test/.
 */
import { mainCommand } from './tabs.js';

export type VipiMood = 'sleep' | 'idle' | 'crawl' | 'yum' | 'content' | 'eat' | 'hiss' | 'shed' | 'alert';

export interface VipiSettings {
  /** Vipi crawls along the status line. */
  enabled: boolean;
  name: string;
  /** Small snakes cross the window when a long command passes after it failed. */
  celebrate: boolean;
  /** How long the passing run must take, in seconds. */
  celebrateAfterSeconds: number;
}

export const DEFAULT_VIPI: VipiSettings = { enabled: true, name: 'Vipi', celebrate: true, celebrateAfterSeconds: 60 };

export interface VipiState {
  /** Commands that passed: Vipi grows with them. */
  fed: number;
  /** Index into SKINS; a passing deploy sheds the skin. */
  skin: number;
  lastEvent?: 'eat' | 'hiss' | 'shed';
  lastEventAt?: number;
  /** Only a deliberate click starts the quiet period. */
  clickedAt?: number;
}

export interface Skin {
  name: string;
  body: string;
  belly: string;
  mark: string;
}

/** Green and red only, no classic yellow. */
export const SKINS: Skin[] = [
  { name: 'Emerald', body: '#2fbf5f', belly: '#9be8b0', mark: '#145a2c' },
  { name: 'Jungle', body: '#1f8f4a', belly: '#6fd08f', mark: '#0b3d1f' },
  { name: 'Ruby band', body: '#2a9d55', belly: '#a6efbd', mark: '#c8323c' },
  { name: 'Obsidian', body: '#24352b', belly: '#5f8c6d', mark: '#3ddc84' },
  { name: 'Mint', body: '#5fe0a0', belly: '#d4fbe4', mark: '#1d7a4b' },
  { name: 'Ember', body: '#b8323a', belly: '#f29aa0', mark: '#3a0d10' },
];

/** Segments of the body: 4 at the start, one more each time the number of passed commands doubles. */
export function vipiLength(fed: number): number {
  return Math.min(12, 4 + Math.floor(Math.log2(Math.max(0, fed) + 1)));
}

/** How long Vipi shows a reaction. */
export const REACTION_MS = { eat: 1800, hiss: 2200, shed: 3000 } as const;
/** No activity for this long: Vipi falls asleep. */
export const SLEEP_MS = 120_000;
export const VIPI_QUIET_MS = 15 * 60_000;

export function vipiMood(i: { now: number; state: VipiState; running: boolean; needsYou: boolean; lastActive: number }): VipiMood {
  const { clickedAt, lastEvent, lastEventAt } = i.state;
  if (clickedAt !== undefined && i.now - clickedAt < VIPI_QUIET_MS) {
    return i.now - clickedAt < REACTION_MS.eat ? 'yum' : 'content';
  }
  if (i.needsYou) return 'alert';
  // A command that ended during the quiet period must not speak when the timer expires.
  if (lastEvent && lastEventAt !== undefined && (clickedAt === undefined || lastEventAt >= clickedAt + VIPI_QUIET_MS) && i.now - lastEventAt < REACTION_MS[lastEvent]) return lastEvent;
  if (i.running || clickedAt !== undefined) return 'crawl';
  if (i.now - i.lastActive > SLEEP_MS) return 'sleep';
  return 'idle';
}

export function vipiEvent(s: VipiState, ev: 'pass' | 'fail' | 'deploy', now: number): VipiState {
  if (ev === 'fail') return { ...s, lastEvent: 'hiss', lastEventAt: now };
  if (ev === 'deploy') return { ...s, fed: s.fed + 1, skin: (s.skin + 1) % SKINS.length, lastEvent: 'shed', lastEventAt: now };
  return { ...s, fed: s.fed + 1, lastEvent: 'eat', lastEventAt: now };
}

/** What Vipi says above its head. */
export function vipiBubble(mood: VipiMood, name: string): string | undefined {
  switch (mood) {
    case 'sleep':
      return 'z z z';
    case 'yum':
    case 'eat':
      return '✓ yum';
    case 'hiss':
      return 'sssss!';
    case 'shed':
      return 'new skin!';
    case 'alert':
      return `${name}: someone needs you →`;
    default:
      return undefined;
  }
}

/** The same command, however it was typed: "cd api && npm  test" and "npm test" count as one. */
export function commandKey(text: string | undefined): string {
  return text ? mainCommand(text).replace(/\s+/g, ' ').trim() : '';
}

export interface Celebration {
  command: string;
  /** Runs it took, the passing one included. */
  attempts: number;
}

/**
 * Counts failed runs per command; a pass that took at least `minSeconds` after one or more failures is a
 * celebration. Ctrl+C (exit 130) is you stopping it, not a failure.
 */
export function afterCommand(tries: Record<string, number>, rec: { text?: string; exit?: number; seconds: number }, minSeconds: number): { tries: Record<string, number>; celebrate?: Celebration } {
  const key = commandKey(rec.text);
  if (!key || rec.exit === 130) return { tries };
  if (rec.exit !== undefined && rec.exit !== 0) return { tries: { ...tries, [key]: (tries[key] ?? 0) + 1 } };
  const failed = tries[key] ?? 0;
  if (!failed) return { tries };
  const rest = { ...tries };
  delete rest[key];
  return rec.seconds >= minSeconds ? { tries: rest, celebrate: { command: key, attempts: failed + 1 } } : { tries: rest };
}
