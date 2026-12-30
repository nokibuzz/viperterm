import { cpSync, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseEvent } from '../src/main/inbox.js';
import { foregroundByTty } from '../src/main/pty.js';
import { mergeSettings, normalizeAssist, readSettings, writeSettings } from '../src/main/settings.js';
import { assistEnv, installIntegration, shellLaunch } from '../src/main/shell.js';
import { applyEvent, emptyInbox, needsYou } from '../src/renderer/inbox.js';
import { DEFAULT_SETTINGS } from '../src/shared/types.js';

describe('foreground processes', () => {
  it('groups foreground commands per tty, oldest first', () => {
    const out = ['ttys003 Ss    100 -zsh', 'ttys003 S+    120 node /usr/local/bin/claude', 'ttys003 S+    130 git status', 'ttys004 S+    200 vim x'].join('\n');
    const fg = foregroundByTty(out);
    expect(fg.get('ttys003')).toEqual(['node /usr/local/bin/claude', 'git status']);
    expect(fg.get('ttys004')).toEqual(['vim x']);
  });
});

describe('shell integration', () => {
  it('starts zsh with our ZDOTDIR and remembers yours', () => {
    const l = shellLaunch('/bin/zsh', '/data/shell', true, { HOME: '/Users/x', ZDOTDIR: '/Users/x/.config/zsh' });
    expect(l.env).toEqual({ ZDOTDIR: '/data/shell/zsh', VIPERTERM_USER_ZDOTDIR: '/Users/x/.config/zsh' });
    expect(shellLaunch('/bin/bash', '/d', true, {}).args).toEqual(['--rcfile', '/d/viperterm.bash', '-i']);
    expect(shellLaunch('/opt/homebrew/bin/fish', '/d', true, {}).args).toEqual(['-l']);
    expect(shellLaunch('/bin/zsh', '/d', false, {}).env).toEqual({});
  });
  it('writes loader files that source your own rc files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vt-'));
    installIntegration(dir);
    expect(readFileSync(join(dir, 'zsh', '.zshrc'), 'utf8')).toContain('builtin source "$ZDOTDIR/.zshrc"');
    expect(readFileSync(join(dir, 'zsh', 'viperterm.zsh'), 'utf8')).toContain('133;D;%s');
  });
  it('installs the shell assist and its plugins, and names the parts that are on', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vt-'));
    const assets = mkdtempSync(join(tmpdir(), 'vt-assets-'));
    cpSync('shell', assets, { recursive: true });
    cpSync('vendor/shell', join(assets, 'plugins'), { recursive: true });
    installIntegration(dir, assets);
    expect(readFileSync(join(dir, 'zsh', 'viperterm.zsh'), 'utf8')).toContain('assist.zsh');
    expect(readFileSync(join(dir, 'viperterm.bash'), 'utf8')).toContain('assist.bash');
    expect(existsSync(join(dir, 'zsh', 'plugins', 'zsh-autosuggestions', 'zsh-autosuggestions.zsh'))).toBe(true);
    expect(existsSync(join(dir, 'zsh', 'plugins', 'zsh-syntax-highlighting', 'highlighters', 'main', 'main-highlighter.zsh'))).toBe(true);
    expect(readFileSync(join(dir, 'zsh', 'assist.zsh'), 'utf8')).toContain('_zsh_autosuggest_start');
    expect(assistEnv({ autosuggest: true, highlight: false, autocorrect: true, completion: true, tools: false })).toBe('autosuggest,autocorrect,completion');
    expect(normalizeAssist({ highlight: false, tools: 'x' as never })).toEqual({ autosuggest: true, highlight: false, autocorrect: true, completion: true, tools: true });
  });
});

describe('settings', () => {
  it('falls back to defaults for broken values', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { fontSize: 999, theme: 'neon' as never, tabBar: 'left' as never, checkUpdates: 'no' as never, devInbox: { enabled: false } });
    expect(s.tabBar).toBe('side');
    expect(s.checkUpdates).toBe(true);
    expect(mergeSettings(DEFAULT_SETTINGS, { tabBar: 'top' }).tabBar).toBe('top');
    expect(s.fontSize).toBe(DEFAULT_SETTINGS.fontSize);
    expect(s.theme).toBe('graphite');
    expect(s.devInbox.enabled).toBe(false);
  });
  it('moves the old default theme to graphite once, and keeps a theme picked on purpose', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vt-settings-'));
    const file = join(dir, 'settings.json');
    writeSettings(file, { theme: 'viper' } as never);
    expect(readSettings(file).theme).toBe('graphite');
    writeSettings(file, { theme: 'daylight' } as never);
    expect(readSettings(file).theme).toBe('daylight');
    writeSettings(file, { links: 'browser', settingsVersion: 2 } as never);
    expect(readSettings(file).links).toBe('external');
    writeSettings(file, { links: 'browser', settingsVersion: 3 } as never);
    expect(readSettings(file).links).toBe('browser');
    writeSettings(file, { theme: 'viper', settingsVersion: 2 } as never);
    expect(readSettings(file).theme).toBe('viper');
    writeSettings(file, { theme: 'viper', externalTerminal: 'iTerm' } as never);
    expect(readSettings(file)).not.toHaveProperty('externalTerminal');
  });
});

describe('dev inbox stream', () => {
  it('parses event lines and keeps the current cards and sessions', () => {
    expect(parseEvent('not json')).toBeUndefined();
    let s = emptyInbox();
    for (const line of [
      '{"type":"card.added","id":"c1","bucket":"now","rule":"r","reason":"waiting 2h","title":"Review MR","at":"2026-12-14T10:00:00Z"}',
      '{"type":"session","id":"s1","kind":"agent","tool":"claude","where":"repo","state":"waiting","waitingFor":"permission","at":"2026-12-14T10:00:00Z"}',
      '{"type":"card.added","id":"c2","bucket":"today","rule":"r","reason":"x","title":"Y","at":"2026-12-14T10:00:00Z"}',
      '{"type":"card.removed","id":"c2","title":"Y","at":"2026-12-14T10:01:00Z"}',
    ]) s = applyEvent(s, parseEvent(line)!);
    expect([...s.cards.keys()]).toEqual(['c1']);
    expect(needsYou(s)).toBe(2);
    s = applyEvent(s, { type: 'session.end', id: 's1', at: '' });
    expect(needsYou(s)).toBe(1);
  });
});
