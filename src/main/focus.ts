import { BrowserWindow } from 'electron';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { MUSIC_EXTENSIONS, type FocusMusicState } from '../shared/types.js';


/** A track's name for the UI: "deep-focus_01.mp3" → "deep-focus 01". */
export const trackTitle = (file: string) => basename(file, extname(file)).replace(/[_]+/g, ' ').trim();

/**
 * Copies the chosen file into ViperTerm's own folder (so it keeps playing after you tidy Downloads) and
 * removes the track it replaces. Returns the copy's path.
 */
export function adoptTrack(dir: string, source: string): string {
  const ext = extname(source).slice(1).toLowerCase();
  if (!MUSIC_EXTENSIONS.includes(ext)) throw new Error(`not an audio file (.${MUSIC_EXTENSIONS.join(', .')})`);
  mkdirSync(dir, { recursive: true });
  const name = basename(source).replace(/[^\w .()-]/g, '_').slice(0, 120);
  const target = join(dir, name);
  if (source !== target) copyFileSync(source, target);
  for (const f of readdirSync(dir)) if (f !== name && f !== 'player.html') rmSync(join(dir, f), { force: true });
  return target;
}

/**
 * Focus music: your own audio file (an .mp3 you picked), played in a small hidden window, on a loop.
 * No web page, so no ads, no consent screens and no network. The window only plays the file next to it.
 */
export class FocusPlayer {
  private win?: BrowserWindow;
  private file = '';
  private volume = 40;
  /** From the player's own media events, so it is right even when muted. */
  private playing = false;
  /** The file did not load or cannot be played (a broken or protected file). */
  private error = '';
  private onState: (s: FocusMusicState) => void;

  constructor(onState: (s: FocusMusicState) => void) {
    this.onState = onState;
  }

  private ensure(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const win = new BrowserWindow({
      width: 320,
      height: 120,
      show: false,
      title: 'Focus music · ViperTerm',
      skipTaskbar: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false },
    });
    const wc = win.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    // Only the local player page; never a site.
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.on('media-started-playing', () => {
      this.playing = true;
      this.error = '';
      this.emit();
    });
    wc.on('media-paused', () => {
      this.playing = false;
      this.emit();
    });
    // After loading: can the browser play this file? A broken or DRM-protected file says so in Focus.
    wc.on('did-stop-loading', () => {
      void this.run(`new Promise((r) => { const a = document.querySelector('audio'); if (!a) return r('no player'); if (a.error) return r('code ' + a.error.code); if (a.readyState >= 2) return r(''); a.addEventListener('canplay', () => r(''), { once: true }); a.addEventListener('error', () => r('code ' + (a.error && a.error.code)), { once: true }); setTimeout(() => r(a.readyState >= 1 ? '' : 'timeout'), 4000); })`).then((v) => {
        this.error = typeof v === 'string' && v ? `Could not play this file (${v}). Try an .mp3.` : '';
        this.emit();
      });
    });
    this.win = win;
    return win;
  }

  private emit(): void {
    this.onState(this.state());
  }

  private run(js: string): Promise<unknown> {
    const wc = this.win && !this.win.isDestroyed() ? this.win.webContents : undefined;
    return wc ? wc.executeJavaScript(js, true).catch(() => undefined) : Promise.resolve();
  }

  /** Plays the file on a loop. The player page sits next to the file, so it loads it as a plain relative path. */
  play(file: string, volume: number): void {
    if (!file || !existsSync(file)) return void this.emit();
    this.volume = Math.min(100, Math.max(0, volume));
    const win = this.ensure();
    if (this.file !== file) {
      this.file = file;
      this.playing = false;
      this.error = '';
      const page = join(file, '..', 'player.html');
      const src = encodeURIComponent(basename(file));
      writeFileSync(page, `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; media-src 'self'; script-src 'unsafe-inline'"><title>${trackTitle(file).replace(/[<&"]/g, '')}</title><audio src="${src}" loop autoplay></audio><script>document.querySelector('audio').volume=${this.volume / 100}</script>`);
      void win.loadFile(page).catch(() => this.emit());
    } else void this.run(`document.querySelector('audio')?.play()`).then(() => this.emit());
    // The smoke run plays its tone muted: a test must not beep through your speakers.
    win.webContents.setAudioMuted(!!process.env.VIPERTERM_SMOKE);
    this.emit();
  }

  pause(): void {
    void this.run(`document.querySelector('audio')?.pause()`).then(() => setTimeout(() => this.emit(), 200));
  }

  resume(): void {
    void this.run(`document.querySelector('audio')?.play()`).then(() => setTimeout(() => this.emit(), 200));
  }

  setVolume(volume: number): void {
    this.volume = Math.min(100, Math.max(0, volume));
    void this.run(`(() => { const a = document.querySelector('audio'); if (a) a.volume = ${this.volume / 100}; })()`).then(() => this.emit());
  }

  stop(): void {
    this.file = '';
    this.playing = false;
    this.error = '';
    const win = this.win;
    this.win = undefined;
    if (win && !win.isDestroyed()) win.destroy();
    this.emit();
  }

  state(): FocusMusicState {
    return { on: !!this.file, playing: this.playing, title: this.file ? trackTitle(this.file) : '', shown: false, volume: this.volume, ...(this.error ? { error: this.error } : {}) };
  }
}
