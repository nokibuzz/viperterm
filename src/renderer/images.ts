import type { Terminal } from '@xterm/xterm';
import { KittyImages, PLACEHOLDER, readPlaceholder, type Piece } from '../shared/kittyImages.js';

/** Draws Kitty placeholder images on a canvas over the terminal's text. */
export class PlaceholderLayer {
  readonly store = new KittyImages();
  private canvas?: HTMLCanvasElement;
  private bitmaps = new Map<string, ImageBitmap | 'loading' | 'failed'>();
  private frame = 0;

  constructor(private term: Terminal) {
    term.onRender(() => this.schedule());
  }

  apply(command: string): void {
    if (this.store.apply(command)) this.schedule();
  }

  private schedule(): void {
    if (!this.frame && (this.store.images.size || this.canvas)) this.frame = requestAnimationFrame(() => ((this.frame = 0), this.draw()));
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    for (const b of this.bitmaps.values()) if (typeof b === 'object') b.close();
    this.canvas?.remove();
  }

  private bitmap(data: string): ImageBitmap | undefined {
    const have = this.bitmaps.get(data);
    if (typeof have === 'object') return have;
    if (!have) {
      this.bitmaps.set(data, 'loading');
      // Decoded here: the page's security policy allows no fetch of data: URLs.
      void Promise.resolve()
        .then(() => createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' })))
        .then((b) => (this.bitmaps.set(data, b), this.schedule()))
        .catch(() => this.bitmaps.set(data, 'failed'));
    }
    return undefined;
  }

  private draw(): void {
    const screen = this.term.element?.querySelector<HTMLElement>('.xterm-screen');
    if (!screen || !screen.clientWidth) return;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'kitty-images';
      screen.appendChild(this.canvas);
    }
    const scale = window.devicePixelRatio || 1;
    const width = screen.clientWidth;
    const height = screen.clientHeight;
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(height * scale);
    const ctx = this.canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    const cw = width / this.term.cols;
    const ch = height / this.term.rows;
    const background = this.term.options.theme?.background ?? '#000';
    const buffer = this.term.buffer.active;
    let cell = buffer.getNullCell();
    for (let y = 0; y < this.term.rows; y++) {
      const line = buffer.getLine(buffer.viewportY + y);
      if (!line) continue;
      let left: Piece | undefined;
      for (let x = 0; x < this.term.cols; x++) {
        cell = line.getCell(x, cell) ?? cell;
        const chars = cell.getChars();
        const piece = chars.startsWith(PLACEHOLDER) ? readPlaceholder(chars, cell.isFgDefault() ? 0 : cell.getFgColor(), left) : undefined;
        left = piece;
        if (!piece) continue;
        // The placeholder glyph itself is never shown.
        ctx.fillStyle = background;
        ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
        const image = this.store.images.get(piece.id);
        const bitmap = image && this.bitmap(image.data);
        if (!image || !bitmap || piece.col >= image.cols || piece.row >= image.rows) continue;
        // The picture keeps its shape, centred in its box of cols × rows cells.
        const fit = Math.min((image.cols * cw) / bitmap.width, (image.rows * ch) / bitmap.height);
        const w = bitmap.width * fit;
        const h = bitmap.height * fit;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x * cw, y * ch, cw + 0.5, ch + 0.5);
        ctx.clip();
        ctx.drawImage(bitmap, (x - piece.col) * cw + (image.cols * cw - w) / 2, (y - piece.row) * ch + (image.rows * ch - h) / 2, w, h);
        ctx.restore();
      }
    }
    // Free decoded pictures whose image is gone.
    const used = new Set([...this.store.images.values()].map((i) => i.data));
    for (const [data, b] of this.bitmaps) {
      if (used.has(data)) continue;
      if (typeof b === 'object') b.close();
      this.bitmaps.delete(data);
    }
  }
}
