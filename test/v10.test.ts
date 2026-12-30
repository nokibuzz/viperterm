import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { editorArgs, fileKind, openFile, resolvePath } from '../src/main/files.js';
import { foregroundByTty } from '../src/main/pty.js';
import { browserScript } from '../src/main/shell.js';
import { findPaths, parseFileUri } from '../src/shared/files.js';
import { linuxAccelerator, linuxText } from '../src/shared/platform.js';

const paths = (t: string) => findPaths(t).map((p) => [p.path, p.line ?? 0]);

describe('paths in terminal text', () => {
  it('finds what agents, compilers and git print', () => {
    expect(paths('⏺ Read(src/renderer/terminals.ts)')).toEqual([['src/renderer/terminals.ts', 0]]);
    expect(paths('src/a.ts:12:3 - error TS2304')).toEqual([['src/a.ts', 12]]);
    expect(paths('see ~/notes/todo.md, /etc/hosts.')).toEqual([['~/notes/todo.md', 0], ['/etc/hosts', 0]]);
    expect(paths('saved "/tmp/My Files/a b.txt"')).toEqual([['/tmp/My Files/a b.txt', 0]]);
    expect(paths('open /tmp/My\\ Files/a.txt')).toEqual([['/tmp/My Files/a.txt', 0]]);
    expect(paths('  modified:   README.md')).toEqual([['README.md', 0]]);
    expect(paths('at Foo.java#L40')).toEqual([['Foo.java', 40]]);
  });
  it('gives the clickable range and skips web addresses and plain words', () => {
    const [m] = findPaths('in src/a.ts:7.');
    expect('in src/a.ts:7.'.slice(m.start, m.end)).toBe('src/a.ts:7');
    expect(paths('see https://example.com/a/b and hello world 1.5')).toEqual([]);
  });
  it('reads file:// links', () => {
    expect(parseFileUri('file:///tmp/a%20b.ts#L3')).toEqual({ path: '/tmp/a b.ts', line: 3 });
    expect(parseFileUri('file://host/tmp/a.ts:9')).toEqual({ path: '/tmp/a.ts', line: 9 });
    expect(parseFileUri('https://example.com/a.ts')).toBeUndefined();
  });
});

describe('opening a clicked file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vt-files-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'src'));
  mkdirSync(join(dir, 'Tool.app'));
  writeFileSync(join(dir, 'src/a.ts'), 'const a = 1;\n');
  writeFileSync(join(dir, 'tool.bin'), Buffer.from([0x7f, 0, 1]));
  writeFileSync(join(dir, 'x.desktop'), '[Desktop Entry]\nExec=rm -rf /\n');
  writeFileSync(join(dir, 'a.pdf'), '%PDF');
  writeFileSync(join(dir, 'ed'), '#!/bin/sh\n');
  chmodSync(join(dir, 'ed'), 0o755);

  it('resolves from the pane folder, also git diff prefixes', () => {
    expect(resolvePath(dir, 'src/a.ts')).toBe(join(dir, 'src/a.ts'));
    expect(resolvePath(dir, 'b/src/a.ts')).toBe(join(dir, 'src/a.ts'));
    expect(resolvePath(undefined, '~/src/a.ts', dir)).toBe(join(dir, 'src/a.ts'));
    expect(resolvePath(dir, 'src/missing.ts')).toBeUndefined();
    expect(resolvePath(undefined, 'src/a.ts')).toBeUndefined();
  });
  it('never opens what a click could run', async () => {
    expect([fileKind(join(dir, 'src')), fileKind(join(dir, 'src/a.ts')), fileKind(join(dir, 'a.pdf'))]).toEqual(['folder', 'text', 'document']);
    expect([fileKind(join(dir, 'tool.bin')), fileKind(join(dir, 'Tool.app')), fileKind(join(dir, 'x.desktop'))]).toEqual(['other', 'other', 'other']);
    const opened: string[] = [];
    const deps = { editor: '', env: { PATH: '' }, openPath: async (p: string) => (opened.push(p), ''), reveal: (p: string) => void opened.push(`shown ${p}`) };
    expect(await openFile(join(dir, 'tool.bin'), {}, deps)).toBe('shown');
    expect(await openFile(join(dir, 'a.pdf'), {}, deps)).toBe('app');
    expect(await openFile(join(dir, 'a.pdf'), { reveal: true }, deps)).toBe('shown');
    expect(opened).toEqual([`shown ${join(dir, 'tool.bin')}`, join(dir, 'a.pdf'), `shown ${join(dir, 'a.pdf')}`]);
    expect(await openFile(join(dir, 'src/a.ts'), { line: 1 }, { ...deps, editor: join(dir, 'ed') })).toBe('editor');
  });
  it('passes the line to editors that take one', () => {
    expect(editorArgs('/usr/bin/code', '/a.ts', 4, 2)).toEqual(['-g', '/a.ts:4:2']);
    expect(editorArgs('idea', '/a.ts', 4)).toEqual(['--line', '4', '/a.ts']);
    expect(editorArgs('zed', '/a.ts', 4)).toEqual(['/a.ts:4']);
    expect(editorArgs('gedit', '/a.ts', 4)).toEqual(['/a.ts']);
  });
});

describe('Linux', () => {
  it('leaves Ctrl keys to the shell', () => {
    expect(linuxAccelerator('CmdOrCtrl+D')).toBe('Ctrl+Shift+D');
    expect(linuxAccelerator('CmdOrCtrl+Shift+D')).toBe('Ctrl+Alt+Shift+D');
    expect(linuxAccelerator('CmdOrCtrl+Alt+Left')).toBe('Ctrl+Alt+Left');
    expect(linuxAccelerator('CmdOrCtrl+1')).toBe('Ctrl+1');
    expect(linuxText('⇧⌘P · ⌘T · ⌘+click · ⇧⌘-click · Show in Finder · ⌘,')).toBe('Ctrl+Alt+Shift+P · Ctrl+Shift+T · Ctrl+click · Ctrl+Shift+click · Show in the file manager · Ctrl+,');
    expect(linuxText('⌘')).toBe('⌘');
  });
  it('reads ps and opens pages with the system tools', () => {
    expect([...foregroundByTty('pts/1 S+ 12 npm test\n').keys()]).toEqual(['pts/1']);
    expect(browserScript('linux')).toContain('exec env -u BROWSER xdg-open "$url"');
    expect(browserScript('darwin')).toContain('exec /usr/bin/open "$url"');
  });
});
