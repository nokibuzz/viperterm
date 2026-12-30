/** Linux has no ⌘ key, and plain Ctrl belongs to the shell (Ctrl+C, Ctrl+D, Ctrl+R…): shortcuts move up one level. */

const ARROW = /^(Left|Right|Up|Down|←|→|↑|↓)$/;
/** Keys a shell does not use with Ctrl alone. */
const FREE = /^[0-9=,+-]$/;

function linuxCombo(key: string, shift: boolean, alt: boolean, ctrl = false): string {
  if (!shift && !alt && !ctrl && FREE.test(key)) return `Ctrl+${key}`;
  if (alt && !shift && ARROW.test(key)) return `Ctrl+Alt+${key}`;
  return shift || alt || ctrl ? `Ctrl+Alt+Shift+${key}` : `Ctrl+Shift+${key}`;
}

/** An Electron accelerator written for the Mac ("CmdOrCtrl+Shift+P"), as it is on Linux. */
export function linuxAccelerator(mac: string): string {
  const parts = mac.split('+');
  if (parts[0] !== 'CmdOrCtrl') return mac;
  const key = parts.pop()!;
  return linuxCombo(key, parts.includes('Shift'), parts.includes('Alt'), parts.includes('Ctrl'));
}

/** Interface text with Mac key names ("⇧⌘P", "⌘+click"), as a Linux user reads it. */
export function linuxText(text: string): string {
  return text
    .replace(/(?:Shift\+Cmd|⇧⌘)[+-]?click/g, 'Ctrl+Shift+click')
    .replace(/(?:Cmd|⌘)[+-]?click/g, 'Ctrl+click')
    .replace(/([⌃⌥⇧]*)⌘([⌃⌥⇧]*)\+?(Enter|[^\s⌘⌃⌥⇧+)/·,.]|[,.](?=\S|\s|$))/g, (_m, a: string, b: string, key: string) => linuxCombo(key, `${a}${b}`.includes('⇧'), `${a}${b}`.includes('⌥'), `${a}${b}`.includes('⌃')))
    .replace(/Cmd\+/g, 'Ctrl+Shift+')
    .replace(/\bFinder\b/g, 'the file manager')
    .replace(/\bthis Mac\b/g, 'this computer');
}
