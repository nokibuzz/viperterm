/** Reopen closed panes, and go back and forward between the panes you used. Pure functions, tested in test/. */

export interface ClosedPane {
  /** The folder the pane was in. */
  cwd?: string;
  /** The tab's name, when the whole tab was closed. */
  tabName?: string;
  /** Where the tab was, when the whole tab was closed. */
  tabIndex?: number;
  /** The tab the pane was split from, and the split direction, when one pane of several was closed. */
  tabId?: string;
  dir?: 'row' | 'column';
  at: number;
}

/** How long a closed pane can be reopened. */
export const REOPEN_MS = 5 * 60_000;
const KEEP = 20;

export function pushClosed(stack: ClosedPane[], entry: ClosedPane): ClosedPane[] {
  return [entry, ...stack].slice(0, KEEP);
}

/** The newest pane closed less than `ttl` ago, and the stack without it and without expired entries. */
export function popClosed(stack: ClosedPane[], now: number, ttl = REOPEN_MS): { entry?: ClosedPane; rest: ClosedPane[] } {
  const live = stack.filter((e) => now - e.at <= ttl);
  return { entry: live[0], rest: live.slice(1) };
}

/** Panes you used, oldest first, and where you are in that list (like a browser's back and forward). */
export interface PaneTrail {
  ids: string[];
  at: number;
}

export const emptyTrail = (): PaneTrail => ({ ids: [], at: -1 });

/** You moved to `id` yourself: forward history is dropped, as in a browser. */
export function visit(t: PaneTrail, id: string, max = 50): PaneTrail {
  if (t.ids[t.at] === id) return t;
  const ids = [...t.ids.slice(0, t.at + 1).filter((x) => x !== id), id].slice(-max);
  return { ids, at: ids.length - 1 };
}

/** One step back (-1) or forward (1), skipping panes that are gone. Undefined id when there is nowhere to go. */
export function step(t: PaneTrail, dir: -1 | 1, exists: (id: string) => boolean): { trail: PaneTrail; id?: string } {
  for (let i = t.at + dir; i >= 0 && i < t.ids.length; i += dir) {
    if (exists(t.ids[i])) return { trail: { ...t, at: i }, id: t.ids[i] };
  }
  return { trail: t };
}
