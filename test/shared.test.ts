import { describe, expect, it } from 'vitest';
import { neighbor, paneIds, removePane, setRatio, splitPane } from '../src/shared/layout.js';
import { agentMatchesTool, agentOf, commandName, dedupeNewestFirst, fuzzyScore, isShell, normalizeUrl, parseHistory, parseNotify, parseOsc133, parseOsc7, parseViperOsc } from '../src/shared/osc.js';
import type { LayoutNode } from '../src/shared/types.js';

describe('layout', () => {
  const one: LayoutNode = { type: 'pane', id: 'a' };
  it('splits, removes and finds neighbors', () => {
    const two = splitPane(one, 'a', 'row', 'b');
    const three = splitPane(two, 'b', 'column', 'c');
    expect(paneIds(three)).toEqual(['a', 'b', 'c']);
    expect(neighbor(three, 'a', 'right')).toBe('b');
    expect(neighbor(three, 'b', 'down')).toBe('c');
    expect(neighbor(three, 'c', 'up')).toBe('b');
    expect(neighbor(three, 'a', 'left')).toBeUndefined();
    expect(paneIds(removePane(three, 'b')!)).toEqual(['a', 'c']);
    expect(removePane(one, 'a')).toBeUndefined();
  });
  it('clamps split ratios', () => {
    const two = splitPane(one, 'a', 'row', 'b');
    expect((setRatio(two, '', 2) as { ratio: number }).ratio).toBe(0.9);
  });
});

describe('escape sequences', () => {
  it('reads OSC 7, 133 and the ViperTerm command line', () => {
    expect(parseOsc7('file://mac.local/Users/x/my%20repo')).toBe('/Users/x/my repo');
    expect(parseOsc7('http://x')).toBeUndefined();
    expect(parseOsc133('D;1')).toEqual({ mark: 'D', exit: 1 });
    expect(parseOsc133('A')).toEqual({ mark: 'A' });
    expect(parseOsc133('Z')).toBeUndefined();
    const b64 = Buffer.from('git commit -m "čćž"').toString('base64');
    expect(parseViperOsc(`cmd;${b64}`)).toEqual({ cmd: 'git commit -m "čćž"' });
  });
  it('treats OSC 9 and 777 as notifications, but not progress reports', () => {
    expect(parseNotify(9, 'Codex needs approval')).toEqual({ body: 'Codex needs approval' });
    expect(parseNotify(9, '4;1;50')).toBeUndefined();
    expect(parseNotify(777, 'notify;Claude Code;Permission needed')).toEqual({ title: 'Claude Code', body: 'Permission needed' });
  });
});

describe('agents and commands', () => {
  it('spots coding agents on the command line', () => {
    expect(agentOf('node /usr/local/bin/claude --resume')).toBe('Claude Code');
    expect(agentOf('/opt/homebrew/bin/codex')).toBe('Codex');
    expect(agentOf('vim claude.md')).toBeUndefined();
    expect(agentMatchesTool('Claude Code', 'claude-code')).toBe(true);
    expect(agentMatchesTool('Codex', 'claude')).toBe(false);
  });
  it('names commands and knows shells', () => {
    expect(commandName('-zsh')).toBe('zsh');
    expect(commandName('/usr/bin/vim x')).toBe('vim');
    expect(isShell('/bin/zsh -l')).toBe(true);
    expect(isShell('npm test')).toBe(false);
  });
});

describe('url bar, history and palette', () => {
  it('normalizes typed URLs; anything else is a search', () => {
    expect(normalizeUrl('gitlab.example.com/a/b')).toBe('https://gitlab.example.com/a/b');
    expect(normalizeUrl('localhost:3000')).toBe('http://localhost:3000');
    expect(normalizeUrl('javascript:alert(1)')).toMatch(/^https:\/\/duckduckgo\.com\/\?q=/);
  });
  it('parses zsh extended history and multi-line commands', () => {
    expect(parseHistory(': 1700000000:0;git status\n: 1700000001:0;echo a\\\nb\nls\n')).toEqual(['git status', 'echo a\nb', 'ls']);
    expect(dedupeNewestFirst(['a', 'b', 'a'])).toEqual(['a', 'b']);
  });
  it('ranks direct matches before scattered ones', () => {
    expect(fuzzyScore('split', 'Split right')).toBe(0);
    expect(fuzzyScore('sr', 'Split right')).toBeGreaterThan(100);
    expect(fuzzyScore('xyz', 'Split right')).toBeUndefined();
  });
});
