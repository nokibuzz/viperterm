import { describe, expect, it } from 'vitest';
import { balance, paneIds, parentDir, splitPane } from '../src/shared/layout.js';
import { emptyTrail, popClosed, pushClosed, REOPEN_MS, step, visit } from '../src/shared/panes.js';
import type { LayoutNode } from '../src/shared/types.js';

const one: LayoutNode = { type: 'pane', id: 'a' };

describe('0.7: split layout', () => {
  it('knows the split direction around a pane', () => {
    const l = splitPane(splitPane(one, 'a', 'row', 'b'), 'b', 'column', 'c');
    expect(parentDir(l, 'a')).toBe('row');
    expect(parentDir(l, 'c')).toBe('column');
    expect(parentDir(one, 'a')).toBeUndefined();
  });

  it('balances three panes in a row to a third each', () => {
    // a | (b | c): the outer split gives a one third, the inner one half of the rest.
    let l = splitPane(one, 'a', 'row', 'b');
    l = splitPane(l, 'b', 'row', 'c');
    const b = balance(l);
    expect(b.type === 'split' && b.ratio).toBeCloseTo(1 / 3);
    expect(b.type === 'split' && b.b.type === 'split' && b.b.ratio).toBeCloseTo(1 / 2);
    expect(paneIds(b)).toEqual(['a', 'b', 'c']);
  });

  it('balances a row next to a column by the row', () => {
    // a | (b / c): b and c are stacked, so a and the stack get half each.
    let l = splitPane(one, 'a', 'row', 'b');
    l = splitPane(l, 'b', 'column', 'c');
    const b = balance({ ...(l as Extract<LayoutNode, { type: 'split' }>), ratio: 0.8 });
    expect(b.type === 'split' && b.ratio).toBeCloseTo(0.5);
  });
});

describe('0.7: reopen closed panes', () => {
  it('gives the newest entry back, within five minutes', () => {
    let s = pushClosed([], { cwd: '/one', at: 1000 });
    s = pushClosed(s, { cwd: '/two', tabId: 't1', dir: 'row', at: 2000 });
    const r = popClosed(s, 3000);
    expect(r.entry?.cwd).toBe('/two');
    expect(popClosed(r.rest, 3000).entry?.cwd).toBe('/one');
  });

  it('forgets panes closed too long ago', () => {
    const s = pushClosed([], { cwd: '/old', at: 0 });
    expect(popClosed(s, REOPEN_MS + 1).entry).toBeUndefined();
    expect(popClosed(s, REOPEN_MS + 1).rest).toEqual([]);
  });

  it('keeps twenty entries', () => {
    let s: ReturnType<typeof pushClosed> = [];
    for (let i = 0; i < 30; i++) s = pushClosed(s, { cwd: `/d${i}`, at: i });
    expect(s).toHaveLength(20);
    expect(s[0].cwd).toBe('/d29');
  });
});

describe('0.7: back and forward between panes', () => {
  const all = () => true;

  it('goes back and forward like a browser', () => {
    let t = visit(visit(visit(emptyTrail(), 'a'), 'b'), 'c');
    let r = step(t, -1, all);
    expect(r.id).toBe('b');
    t = r.trail;
    // Focusing the pane you stepped to changes nothing.
    t = visit(t, 'b');
    r = step(t, -1, all);
    expect(r.id).toBe('a');
    r = step(r.trail, 1, all);
    expect(r.id).toBe('b');
    r = step(r.trail, 1, all);
    expect(r.id).toBe('c');
    expect(step(r.trail, 1, all).id).toBeUndefined();
  });

  it('drops forward history when you move somewhere new', () => {
    let t = visit(visit(visit(emptyTrail(), 'a'), 'b'), 'c');
    t = step(t, -1, all).trail;
    t = visit(t, 'd');
    expect(t.ids).toEqual(['a', 'b', 'd']);
    expect(step(t, 1, all).id).toBeUndefined();
  });

  it('skips panes that were closed', () => {
    const t = visit(visit(visit(emptyTrail(), 'a'), 'b'), 'c');
    expect(step(t, -1, (id) => id !== 'b').id).toBe('a');
  });

  it('keeps one entry per pane', () => {
    const t = visit(visit(visit(emptyTrail(), 'a'), 'b'), 'a');
    expect(t.ids).toEqual(['b', 'a']);
  });
});
