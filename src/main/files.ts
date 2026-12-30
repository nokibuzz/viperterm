import { execFile, spawn } from 'node:child_process';
import { accessSync, closeSync, constants, existsSync, openSync, readSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, extname, isAbsolute, join, resolve } from 'node:path';

/**
 * Opening a file you clicked in the terminal. Terminal output is not trusted, so nothing a click could run is
 * ever opened: text goes to an editor, known documents to their app, everything else is only shown in its folder.
 */

/** The file a printed path means, from the pane's folder. git diffs prefix paths with a/ and b/. */
export function resolvePath(cwd: string | undefined, path: string, home = homedir()): string | undefined {
  const expanded = path === '~' || path.startsWith('~/') ? join(home, path.slice(1)) : path;
  if (!isAbsolute(expanded) && !cwd) return undefined;
  for (const p of [expanded, /^[ab]\//.test(path) ? path.slice(2) : '']) {
    if (!p) continue;
    const full = isAbsolute(p) ? p : resolve(cwd!, p);
    if (existsSync(full)) return full;
  }
  return undefined;
}

const DOCUMENTS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.heic', '.bmp', '.tif', '.tiff', '.mp4', '.mov', '.webm', '.mp3', '.wav', '.m4a', '.docx', '.xlsx', '.pptx', '.odt', '.ods', '.odp', '.pages', '.numbers', '.key', '.zip']);
/** Text files a desktop would run or follow instead of editing. */
const LAUNCHERS = new Set(['.desktop', '.webloc', '.inetloc', '.fileloc', '.url']);

function isText(file: string): boolean {
  const buf = Buffer.alloc(8192);
  const fd = openSync(file, 'r');
  try {
    return !buf.subarray(0, readSync(fd, buf, 0, buf.length, 0)).includes(0);
  } finally {
    closeSync(fd);
  }
}

export type FileKind = 'folder' | 'text' | 'document' | 'other';

export function fileKind(file: string): FileKind {
  const st = statSync(file);
  const ext = extname(file).toLowerCase();
  if (st.isDirectory()) return /\.(app|bundle|workflow|prefpane|pkg)$/i.test(file) ? 'other' : 'folder';
  if (!st.isFile() || LAUNCHERS.has(ext)) return 'other';
  if (DOCUMENTS.has(ext)) return 'document';
  return isText(file) ? 'text' : 'other';
}

/** Editors that can jump to a line, in the order they are picked. */
const EDITORS = ['cursor', 'code', 'codium', 'zed', 'subl', 'idea'] as const;
const MAC_BUNDLED: Record<string, string> = {
  cursor: 'Cursor.app/Contents/Resources/app/bin/cursor',
  code: 'Visual Studio Code.app/Contents/Resources/app/bin/code',
  codium: 'VSCodium.app/Contents/Resources/app/bin/codium',
  zed: 'Zed.app/Contents/MacOS/cli',
  subl: 'Sublime Text.app/Contents/SharedSupport/bin/subl',
};

function which(name: string, env: NodeJS.ProcessEnv): string | undefined {
  const dirs = (env.PATH ?? '').split(delimiter).filter(Boolean);
  const found = dirs.map((d) => join(d, name)).concat(process.platform === 'darwin' && MAC_BUNDLED[name] ? ['/Applications', join(homedir(), 'Applications')].map((d) => join(d, MAC_BUNDLED[name])) : []);
  return found.find((p) => {
    try {
      accessSync(p, constants.X_OK);
      return statSync(p).isFile();
    } catch {
      return false;
    }
  });
}

export function editorArgs(editor: string, file: string, line?: number, column?: number): string[] {
  const name = editor.split('/').pop()!.toLowerCase();
  const at = line ? `${file}:${line}${column ? `:${column}` : ''}` : file;
  if (/^(code|code-insiders|codium|cursor|windsurf)$/.test(name)) return line ? ['-g', at] : [file];
  if (name === 'idea') return line ? ['--line', String(line), file] : [file];
  if (name === 'zed' || name === 'subl' || (name === 'cli' && editor.includes('Zed.app'))) return [at];
  return [file];
}

/** `preferred` is the `editor` setting: a command, "default" (the system's text editor) or empty (find one). */
export function findEditor(preferred: string, env: NodeJS.ProcessEnv): string | undefined {
  if (preferred === 'default') return undefined;
  if (preferred) return which(preferred, env) ?? (existsSync(preferred) ? preferred : undefined);
  for (const name of EDITORS) {
    const found = which(name, env);
    if (found) return found;
  }
  return undefined;
}

export interface OpenDeps {
  editor: string;
  env: NodeJS.ProcessEnv;
  openPath: (path: string) => Promise<string>;
  reveal: (path: string) => void;
}

export async function openFile(file: string, pos: { line?: number; column?: number; reveal?: boolean }, deps: OpenDeps): Promise<'editor' | 'app' | 'shown'> {
  const kind = fileKind(file);
  const show = () => (deps.reveal(file), 'shown' as const);
  if (pos.reveal || kind === 'other') return show();
  if (kind !== 'text') return (await deps.openPath(file)) ? show() : 'app';
  const editor = findEditor(deps.editor, deps.env);
  if (editor) {
    spawn(editor, editorArgs(editor, file, pos.line, pos.column), { env: deps.env, detached: true, stdio: 'ignore' })
      .on('error', () => deps.reveal(file))
      .unref();
    return 'editor';
  }
  if (process.platform === 'darwin') {
    // -t: the default text editor. Never the file's own app, which may run it.
    return new Promise((done) => execFile('open', ['-t', file], (err) => done(err ? show() : 'editor')));
  }
  // Without an editor, an executable script could be run by the desktop: show it instead.
  if (statSync(file).mode & 0o111) return show();
  return (await deps.openPath(file)) ? show() : 'app';
}
