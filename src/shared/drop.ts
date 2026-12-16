/**
 * Files dropped on a terminal: their paths are typed at the cursor, shell-escaped, as macOS terminals do.
 * Claude Code and Codex read a dropped image or file path and attach it.
 */

/** A path a shell reads as one word: every character outside a safe set gets a backslash. */
export function shellEscape(path: string): string {
  return path.replace(/([^A-Za-z0-9_\-.,:/@+=%~^])/g, '\\$1');
}

/** file:// URLs (text/uri-list) to paths; anything else is left out. */
export function pathsFromUriList(list: string): string[] {
  return list
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && /^file:\/\//i.test(l))
    .flatMap((l) => {
      try {
        return [decodeURIComponent(new URL(l).pathname)];
      } catch {
        return [];
      }
    });
}

/** What to type for a drop: escaped paths separated by spaces, with a space after the last. */
export function dropText(paths: string[]): string {
  const clean = paths.filter((p) => p && !/[\r\n]/.test(p));
  return clean.length ? `${clean.map(shellEscape).join(' ')} ` : '';
}
