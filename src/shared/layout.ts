import type { LayoutNode } from './types.js';

/** Pure operations on a tab's split tree. Each leaf is one terminal pane. */

export function paneIds(node: LayoutNode): string[] {
  return node.type === 'pane' ? [node.id] : [...paneIds(node.a), ...paneIds(node.b)];
}

/** Split `id` in two. `row` puts the new pane on the right, `column` below. */
export function splitPane(node: LayoutNode, id: string, dir: 'row' | 'column', newId: string, cwd?: string): LayoutNode {
  if (node.type === 'pane') return node.id === id ? { type: 'split', dir, a: node, b: { type: 'pane', id: newId, cwd }, ratio: 0.5 } : node;
  return { ...node, a: splitPane(node.a, id, dir, newId, cwd), b: splitPane(node.b, id, dir, newId, cwd) };
}

/** Remove a pane; its sibling takes its place. Undefined when the last pane is gone. */
export function removePane(node: LayoutNode, id: string): LayoutNode | undefined {
  if (node.type === 'pane') return node.id === id ? undefined : node;
  const a = removePane(node.a, id);
  const b = removePane(node.b, id);
  if (!a) return b;
  if (!b) return a;
  return { ...node, a, b };
}

export function setRatio(node: LayoutNode, path: string, ratio: number): LayoutNode {
  if (node.type === 'pane') return node;
  if (path === '') return { ...node, ratio: Math.min(0.9, Math.max(0.1, ratio)) };
  const [head, rest] = [path[0], path.slice(1)];
  return head === 'a' ? { ...node, a: setRatio(node.a, rest, ratio) } : { ...node, b: setRatio(node.b, rest, ratio) };
}

export function mapPanes(node: LayoutNode, fn: (p: Extract<LayoutNode, { type: 'pane' }>) => LayoutNode): LayoutNode {
  if (node.type === 'pane') return fn(node);
  return { ...node, a: mapPanes(node.a, fn), b: mapPanes(node.b, fn) };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function paneRects(node: LayoutNode, r: Rect = { x: 0, y: 0, w: 1, h: 1 }): Map<string, Rect> {
  if (node.type === 'pane') return new Map([[node.id, r]]);
  const first: Rect = node.dir === 'row' ? { ...r, w: r.w * node.ratio } : { ...r, h: r.h * node.ratio };
  const second: Rect = node.dir === 'row' ? { ...r, x: r.x + first.w, w: r.w - first.w } : { ...r, y: r.y + first.h, h: r.h - first.h };
  return new Map([...paneRects(node.a, first), ...paneRects(node.b, second)]);
}

/** The nearest pane in a direction, by the centers of the panes' rectangles. */
export function neighbor(node: LayoutNode, id: string, dir: 'left' | 'right' | 'up' | 'down'): string | undefined {
  const rects = paneRects(node);
  const from = rects.get(id);
  if (!from) return undefined;
  const cx = from.x + from.w / 2;
  const cy = from.y + from.h / 2;
  let best: { id: string; d: number } | undefined;
  for (const [other, r] of rects) {
    if (other === id) continue;
    const ox = r.x + r.w / 2;
    const oy = r.y + r.h / 2;
    const ok = dir === 'left' ? r.x + r.w <= from.x + 1e-9 : dir === 'right' ? r.x >= from.x + from.w - 1e-9 : dir === 'up' ? r.y + r.h <= from.y + 1e-9 : r.y >= from.y + from.h - 1e-9;
    if (!ok) continue;
    const d = Math.hypot(ox - cx, oy - cy);
    if (!best || d < best.d) best = { id: other, d };
  }
  return best?.id;
}

/** The direction of the split that holds `id` directly: where a reopened pane goes back. */
export function parentDir(node: LayoutNode, id: string): 'row' | 'column' | undefined {
  if (node.type === 'pane') return undefined;
  if ((node.a.type === 'pane' && node.a.id === id) || (node.b.type === 'pane' && node.b.id === id)) return node.dir;
  return parentDir(node.a, id) ?? parentDir(node.b, id);
}

/** How many panes sit side by side along `dir` in this subtree. */
function span(node: LayoutNode, dir: 'row' | 'column'): number {
  return node.type === 'split' && node.dir === dir ? span(node.a, dir) + span(node.b, dir) : 1;
}

/** Equal sizes: every pane in a row (or column) of splits gets the same share. */
export function balance(node: LayoutNode): LayoutNode {
  if (node.type === 'pane') return node;
  const a = span(node.a, node.dir);
  return { ...node, ratio: a / (a + span(node.b, node.dir)), a: balance(node.a), b: balance(node.b) };
}

/*
 * The same tree also arranges whole tabs on one screen: there each leaf is a tab, not a pane.
 */

const leaf = (id: string): LayoutNode => ({ type: 'pane', id });

/** All ids in one row ("row") or one column ("column"), equal sizes. */
export function line(ids: string[], dir: 'row' | 'column'): LayoutNode | undefined {
  if (!ids.length) return undefined;
  return balance(ids.slice(1).reduce<LayoutNode>((a, id) => ({ type: 'split', dir, a, b: leaf(id), ratio: 0.5 }), leaf(ids[0])));
}

/** A grid as square as it gets; the upper rows take the extra ones (five: three above, two below). */
export function grid(ids: string[]): LayoutNode | undefined {
  const cols = Math.ceil(Math.sqrt(ids.length));
  const count = Math.ceil(ids.length / cols);
  const rows: LayoutNode[] = [];
  for (let r = 0, at = 0; r < count; r++) {
    const size = Math.ceil((ids.length - at) / (count - r));
    rows.push(line(ids.slice(at, at + size), 'row')!);
    at += size;
  }
  if (!rows.length) return undefined;
  return rows.slice(1).reduce((a, b, i) => ({ type: 'split', dir: 'column', a, b, ratio: (i + 1) / (i + 2) }), rows[0]);
}

/** Keeps only the leaves `keep` accepts. Undefined when none is left. */
export function prune(node: LayoutNode | undefined, keep: (id: string) => boolean): LayoutNode | undefined {
  return node && paneIds(node).filter((id) => !keep(id)).reduce<LayoutNode | undefined>((n, id) => n && removePane(n, id), node);
}

export type Side = 'left' | 'right' | 'top' | 'bottom';

/** Puts `id` on one side of `target`, taking it from where it was. */
export function placeBeside(node: LayoutNode, id: string, target: string, side: Side): LayoutNode {
  if (id === target) return node;
  const rest = removePane(node, id);
  if (!rest || !paneIds(rest).includes(target)) return node;
  const dir = side === 'left' || side === 'right' ? 'row' : 'column';
  return mapPanes(rest, (p) => {
    if (p.id !== target) return p;
    const [a, b] = side === 'left' || side === 'top' ? [leaf(id), p] : [p, leaf(id)];
    return { type: 'split', dir, a, b, ratio: 0.5 };
  });
}

export function swapPanes(node: LayoutNode, a: string, b: string): LayoutNode {
  return mapPanes(node, (p) => (p.id === a ? { ...p, id: b } : p.id === b ? { ...p, id: a } : p));
}

/** Where a tile dropped at (x, y), 0–1 inside the target, goes: the middle swaps, else the nearest side. */
export function dropZone(x: number, y: number, canSwap: boolean): Side | 'swap' {
  if (canSwap && Math.abs(x - 0.5) < 0.2 && Math.abs(y - 0.5) < 0.2) return 'swap';
  const sides: [Side, number][] = [['left', x], ['right', 1 - x], ['top', y], ['bottom', 1 - y]];
  return sides.reduce((best, s) => (s[1] < best[1] ? s : best))[0];
}

/** The lines between the tiles: `path` names the split for setRatio, `box` is the area it divides. */
export function splitLines(node: LayoutNode, box: Rect = { x: 0, y: 0, w: 1, h: 1 }, path = ''): { path: string; dir: 'row' | 'column'; ratio: number; box: Rect }[] {
  if (node.type === 'pane') return [];
  const { dir, ratio } = node;
  const a: Rect = dir === 'row' ? { ...box, w: box.w * ratio } : { ...box, h: box.h * ratio };
  const b: Rect = dir === 'row' ? { ...box, x: box.x + a.w, w: box.w - a.w } : { ...box, y: box.y + a.h, h: box.h - a.h };
  return [{ path, dir, ratio, box }, ...splitLines(node.a, a, `${path}a`), ...splitLines(node.b, b, `${path}b`)];
}
