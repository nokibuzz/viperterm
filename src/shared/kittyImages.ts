/**
 * The part of Kitty's graphics protocol that Claude Code uses, which xterm.js lacks: a PNG sent in chunks as a
 * "virtual" image, shown wherever the text has placeholder characters (U+10EEEE). The character's colour names
 * the image and its combining marks name the row and column of the piece.
 * https://sw.kovidgoyal.net/kitty/graphics-protocol/#unicode-placeholders
 */

export const PLACEHOLDER = '\u{10EEEE}';
const START = '\x1b_G';
const END = '\x1b\\';
/** Chunks are at most 4096 bytes of payload; anything far longer is not ours and passes through. */
const MAX_SEQUENCE = 64 * 1024;
const MAX_IMAGE = 24 * 1024 * 1024;
const MAX_IMAGES = 64;

/** Takes graphics commands out of the terminal stream, also when a chunk boundary splits one. */
export class KittyFilter {
  private pending = '';
  private hidden = false;

  /**
   * Placeholder characters are written as invisible text: their marks would otherwise show around the picture.
   * A run cut by the end of a chunk stays invisible until it ends.
   */
  private hide(text: string): string {
    if (!text) return text;
    let head = '';
    if (this.hidden) {
      head = /^(?:\u{10EEEE}|\p{M})*/u.exec(text)![0];
      text = text.slice(head.length);
      if (!text) return head;
      this.hidden = false;
      head += '\x1b[28m';
    }
    return (
      head +
      text.replace(/(?:\u{10EEEE}\p{M}*)+/gu, (run, at: number) => {
        const open = at + run.length === text.length;
        if (open) this.hidden = true;
        return `\x1b[8m${run}${open ? '' : '\x1b[28m'}`;
      })
    );
  }

  push(data: string): { text: string; commands: string[] } {
    let rest = this.pending + data;
    this.pending = '';
    let text = '';
    const commands: string[] = [];
    for (;;) {
      const at = rest.indexOf(START);
      if (at < 0) break;
      const end = rest.indexOf(END, at + START.length);
      if (end < 0) {
        if (rest.length - at > MAX_SEQUENCE) break;
        this.pending = rest.slice(at);
        return { text: this.hide(text + rest.slice(0, at)), commands };
      }
      text += rest.slice(0, at);
      commands.push(rest.slice(at + START.length, end));
      rest = rest.slice(end + END.length);
    }
    // The start of a command may be cut in half.
    const cut = rest.endsWith('\x1b_') ? 2 : rest.endsWith('\x1b') ? 1 : 0;
    this.pending = rest.slice(rest.length - cut);
    return { text: this.hide(text + rest.slice(0, rest.length - cut)), commands };
  }
}

export interface TerminalImage {
  /** Base64 PNG. */
  data: string;
  /** Size of the box in cells. */
  cols: number;
  rows: number;
}

/** Images by id. Only data sent through the terminal is taken: never a file path a program names. */
export class KittyImages {
  readonly images = new Map<number, TerminalImage>();
  private upload?: { keys: Record<string, string>; data: string };

  /** True when what is on screen may look different now. */
  apply(command: string): boolean {
    const semi = command.indexOf(';');
    const keys = Object.fromEntries((semi < 0 ? command : command.slice(0, semi)).split(',').map((p) => p.split('=') as [string, string]));
    const payload = semi < 0 ? '' : command.slice(semi + 1);
    const action = keys.a ?? (this.upload ? 'more' : 't');
    if (action === 'd') return this.remove(keys);
    if (action === 'p') {
      const image = this.images.get(Number(keys.i));
      if (!image || keys.U !== '1') return false;
      image.cols = Number(keys.c) || image.cols;
      image.rows = Number(keys.r) || image.rows;
      return true;
    }
    if (action === 't' || action === 'T') this.upload = keys.f === '100' && (keys.t ?? 'd') === 'd' && keys.i ? { keys, data: '' } : undefined;
    else if (action !== 'more') return false;
    const up = this.upload;
    if (!up) return false;
    up.data += payload;
    if (up.data.length > MAX_IMAGE) this.upload = undefined;
    else if (keys.m !== '1') {
      this.upload = undefined;
      const id = Number(up.keys.i);
      this.images.delete(id);
      this.images.set(id, { data: up.data, cols: Number(up.keys.c) || 1, rows: Number(up.keys.r) || 1 });
      if (this.images.size > MAX_IMAGES) this.images.delete(this.images.keys().next().value!);
      return true;
    }
    return false;
  }

  private remove(keys: Record<string, string>): boolean {
    this.upload = undefined;
    const what = (keys.d ?? 'a').toLowerCase();
    if (what === 'a') this.images.clear();
    else if (what === 'i') this.images.delete(Number(keys.i));
    else return false;
    return true;
  }
}

/** Kitty's row and column numbers, as combining marks: the n-th mark means n. */
const MARKS = new Map(
  '305 30d 30e 310 312 33d 33e 33f 346 34a 34b 34c 350 351 352 357 35b 363 364 365 366 367 368 369 36a 36b 36c 36d 36e 36f 483 484 485 486 487 592 593 594 595 597 598 599 59c 59d 59e 59f 5a0 5a1 5a8 5a9 5ab 5ac 5af 5c4 610 611 612 613 614 615 616 617 657 658 659 65a 65b 65d 65e 6d6 6d7 6d8 6d9 6da 6db 6dc 6df 6e0 6e1 6e2 6e4 6e7 6e8 6eb 6ec 730 732 733 735 736 73a 73d 73f 740 741 743 745 747 749 74a 7eb 7ec 7ed 7ee 7ef 7f0 7f1 7f3 816 817 818 819 81b 81c 81d 81e 81f 820 821 822 823 825 826 827 829 82a 82b 82c 82d 951 953 954 f82 f83 f86 f87 135d 135e 135f 17dd 193a 1a17 1a75 1a76 1a77 1a78 1a79 1a7a 1a7b 1a7c 1b6b 1b6d 1b6e 1b6f 1b70 1b71 1b72 1b73 1cd0 1cd1 1cd2 1cda 1cdb 1ce0 1dc0 1dc1 1dc3 1dc4 1dc5 1dc6 1dc7 1dc8 1dc9 1dcb 1dcc 1dd1 1dd2 1dd3 1dd4 1dd5 1dd6 1dd7 1dd8 1dd9 1dda 1ddb 1ddc 1ddd 1dde 1ddf 1de0 1de1 1de2 1de3 1de4 1de5 1de6 1dfe 20d0 20d1 20d4 20d5 20d6 20d7 20db 20dc 20e1 20e7 20e9 20f0 2cef 2cf0 2cf1 2de0 2de1 2de2 2de3 2de4 2de5 2de6 2de7 2de8 2de9 2dea 2deb 2dec 2ded 2dee 2def 2df0 2df1 2df2 2df3 2df4 2df5 2df6 2df7 2df8 2df9 2dfa 2dfb 2dfc 2dfd 2dfe 2dff a66f a67c a67d a6f0 a6f1 a8e0 a8e1 a8e2 a8e3 a8e4 a8e5 a8e6 a8e7 a8e8 a8e9 a8ea a8eb a8ec a8ed a8ee a8ef a8f0 a8f1 aab0 aab2 aab3 aab7 aab8 aabe aabf aac1 fe20 fe21 fe22 fe23 fe24 fe25 fe26 10a0f 10a38 1d185 1d186 1d187 1d188 1d189 1d1aa 1d1ab 1d1ac 1d1ad 1d242 1d243 1d244'.split(' ').map((hex, i) => [parseInt(hex, 16), i]),
);

export interface Piece {
  id: number;
  row: number;
  col: number;
  high: number;
}

/**
 * One placeholder cell. `color` is the cell's foreground (the low 24 bits of the image id). Marks left out are
 * taken from the placeholder to the left, as in Kitty.
 */
export function readPlaceholder(chars: string, color: number, left?: Piece): Piece | undefined {
  if (!chars.startsWith(PLACEHOLDER)) return undefined;
  const marks = [...chars.slice(PLACEHOLDER.length)].map((c) => MARKS.get(c.codePointAt(0)!));
  const follows = left && left.id % 0x1000000 === color && (marks[0] === undefined || marks[0] === left.row) && (marks[1] === undefined || marks[1] === left.col + 1);
  const row = marks[0] ?? (follows ? left.row : 0);
  const col = marks[1] ?? (follows ? left.col + 1 : 0);
  const high = marks[2] ?? (follows ? left.high : 0);
  return { id: high * 0x1000000 + color, row, col, high };
}
