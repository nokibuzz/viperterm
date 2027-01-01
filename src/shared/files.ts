/** Finds file paths in terminal text, as agents, compilers, git and `ls` print them. */

export interface PathMatch {
  /** Where the clickable text starts and ends in the line. */
  start: number;
  end: number;
  path: string;
  line?: number;
  column?: number;
}

// Quoted text may hold spaces; a bare path ends at a space (unless escaped), a bracket or a quote.
const TOKEN = /"([^"\n]+)"|'([^'\n]+)'|`([^`\n]+)`|((?:\\ |[^\s"'`()[\]{}<>|;,=])+)/g;
/** `file:12`, `file:12:3` and `file#L12`. */
const POSITION = /(?::(\d+)(?::(\d+))?|#L(\d+)(?:-L?\d+)?)$/;
const LOOKS_LIKE_PATH = /\/|^~$|^\.?[\w@+-][\w@+. -]*\.[A-Za-z][A-Za-z0-9]{0,9}$|^\.[A-Za-z][\w.-]+$/;

/** Pictures ViperTerm can show by itself. */
const PICTURE = 'png|jpe?g|gif|webp|bmp|svg|avif|ico|heic|heif|tiff?';
const IS_PICTURE = new RegExp(`\\.(?:${PICTURE})$`, 'i');
export const isPicture = (path: string) => IS_PICTURE.test(path);
/** A picture's path printed bare, with spaces in it: "/Users/me/Documents/Screenshot 2027-01-01 at 10.00.png". */
const SPACED_PICTURE = new RegExp(`(?<![^\\s"'\`(\\[:=])(?:~|\\.{1,2})?/[^\\n"'\`]*?\\.(?:${PICTURE})(?![\\w/])`, 'gi');

/** Candidates only: the caller checks which of them exist before making them clickable. */
export function findPaths(text: string, limit = 40): PathMatch[] {
  const out: PathMatch[] = [];
  for (const m of text.matchAll(TOKEN)) {
    const quoted = m[1] ?? m[2] ?? m[3];
    let raw = quoted ?? m[4];
    const start = m.index + (quoted === undefined ? 0 : 1);
    raw = raw.replace(/[.:!?]+$/, '');
    if (raw.includes('://')) continue;
    const pos = POSITION.exec(raw);
    const path = (pos ? raw.slice(0, pos.index) : raw).replace(/\\ /g, ' ');
    if (path.length < 2 || path.length > 1024 || !LOOKS_LIKE_PATH.test(path) || /^\/+$/.test(path)) continue;
    const line = Number(pos?.[1] ?? pos?.[3]) || undefined;
    out.push({ start, end: start + raw.length, path, line, column: Number(pos?.[2]) || undefined });
    if (out.length >= limit) return out;
  }
  for (const m of text.matchAll(SPACED_PICTURE)) {
    // "run /bin/x on /tmp/a b.png": the picture's path may start at any of the paths before its end.
    for (const from of m[0].matchAll(/(?<!\S)(?:~|\.{1,2})?\/(?!\/)|^[^\s/]*\/(?!\/)/g)) {
      const raw = m[0].slice(from.index);
      if (!/\s/.test(raw)) continue;
      if (out.length >= limit) return out;
      const start = m.index + from.index;
      out.push({ start, end: start + raw.length, path: raw.replace(/\\ /g, ' '), line: undefined, column: undefined });
    }
  }
  return out;
}

/** A `file://` link (OSC 8), as the path and line it names. */
export function parseFileUri(uri: string): { path: string; line?: number } | undefined {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'file:') return undefined;
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return undefined;
  }
  const pos = POSITION.exec(path) ?? /^#L?(\d+)/.exec(url.hash);
  if (pos?.index !== undefined && pos.input === path) path = path.slice(0, pos.index);
  return { path, line: Number(pos?.[1] ?? pos?.[3]) || undefined };
}
