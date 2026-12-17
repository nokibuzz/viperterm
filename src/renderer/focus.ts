import { api } from './api.js';

/** A running focus block (or its break), kept across a reload of the window. */
export interface FocusRun {
  phase: 'focus' | 'break';
  startedAt: number;
  endsAt: number;
  /** Paused at this time; the remaining time is endsAt - pausedAt. */
  pausedAt?: number;
  /** Focus blocks finished today. */
  done: number;
}

export interface HeldNote {
  title: string;
  body: string;
  paneId?: string;
  at: number;
}

const KEY = 'focus-run';

export function loadRun(now = Date.now()): FocusRun | undefined {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as FocusRun | null;
    // A block that ended while ViperTerm was closed is over.
    if (!r || (!r.pausedAt && r.endsAt < now - 60_000)) return undefined;
    return r;
  } catch {
    return undefined;
  }
}

export function saveRun(r: FocusRun | undefined): void {
  if (r) localStorage.setItem(KEY, JSON.stringify(r));
  else localStorage.removeItem(KEY);
}

/** Milliseconds left (never negative). */
export const remaining = (r: FocusRun, now: number) => Math.max(0, (r.pausedAt ?? now) > r.endsAt ? 0 : r.endsAt - (r.pausedAt ?? now));

/** "24:59", or "1:04:10" for long blocks. */
export function clock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function startRun(minutes: number, now = Date.now(), done = 0): FocusRun {
  return { phase: 'focus', startedAt: now, endsAt: now + minutes * 60_000, done };
}

export function pauseRun(r: FocusRun, now = Date.now()): FocusRun {
  return r.pausedAt ? r : { ...r, pausedAt: now };
}

export function resumeRun(r: FocusRun, now = Date.now()): FocusRun {
  if (!r.pausedAt) return r;
  const { pausedAt, ...rest } = r;
  return { ...rest, endsAt: now + (r.endsAt - pausedAt) };
}

/** The next step when time is up: focus → break (if any) → done. */
export function nextPhase(r: FocusRun, breakMinutes: number, now = Date.now()): FocusRun | undefined {
  if (r.phase === 'focus' && breakMinutes > 0) return { phase: 'break', startedAt: now, endsAt: now + breakMinutes * 60_000, done: r.done + 1 };
  return undefined;
}

/**
 * Notifications that can wait are held while you focus: a finished command, "your turn". A permission
 * prompt, a failed command or a bell still comes at once. Held ones are shown when the block ends.
 */
export const focusGate: { holding: boolean; held: HeldNote[]; changed?: () => void } = { holding: false, held: [] };

export function notify(title: string, body: string, paneId?: string, urgent = false): void {
  if (focusGate.holding && !urgent) {
    focusGate.held.push({ title, body, paneId, at: Date.now() });
    if (focusGate.held.length > 200) focusGate.held.shift();
    focusGate.changed?.();
    return;
  }
  api.notify(title, body, paneId);
}

/** A short two-tone chime when a block ends (Web Audio; no file to ship). */
export function chime(volume = 0.25): void {
  try {
    const ctx = new AudioContext();
    const tone = (freq: number, at: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0, ctx.currentTime + at);
      g.gain.linearRampToValueAtTime(volume, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.9);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 1);
    };
    tone(660, 0);
    tone(880, 0.25);
    setTimeout(() => void ctx.close(), 1600);
  } catch {
    // no audio: the notification still says it
  }
}
