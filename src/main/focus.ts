import { BrowserWindow, shell } from 'electron';
import type { FocusMusicState } from '../shared/types.js';

const PARTITION = 'persist:viperterm-focus';

/**
 * Focus music: a small, normally hidden window that plays one page (a YouTube video or playlist).
 * Its own cookie store (YouTube's consent choice stays there), no access to ViperTerm, http(s) only.
 * "Show player" brings it up, for a consent page, an ad or to pick another track.
 */
export class FocusPlayer {
  private win?: BrowserWindow;
  private url = '';
  private volume = 40;
  private onState: (s: FocusMusicState) => void;

  constructor(onState: (s: FocusMusicState) => void) {
    this.onState = onState;
  }

  private ensure(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const win = new BrowserWindow({
      width: 520,
      height: 360,
      show: false,
      title: 'Focus music · ViperTerm',
      autoHideMenuBar: true,
      skipTaskbar: true,
      webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false },
    });
    const wc = win.webContents;
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (e, url) => {
      if (!/^https?:\/\//i.test(url)) e.preventDefault();
    });
    // Closing the player window hides it; the music goes on until Focus stops it.
    win.on('close', (e) => {
      if (this.win === win && this.url) {
        e.preventDefault();
        win.hide();
        this.emit();
      }
    });
    for (const ev of ['did-stop-loading', 'media-started-playing', 'media-paused', 'audio-state-changed', 'page-title-updated'] as const) wc.on(ev as 'did-stop-loading', () => this.emit());
    wc.on('did-stop-loading', () => void this.applyVolume());
    this.win = win;
    return win;
  }

  private emit(): void {
    const wc = this.win && !this.win.isDestroyed() ? this.win.webContents : undefined;
    this.onState({
      on: !!this.url,
      playing: !!wc && wc.isCurrentlyAudible(),
      title: wc?.getTitle().replace(/ - YouTube$/, '') ?? '',
      shown: !!this.win && !this.win.isDestroyed() && this.win.isVisible(),
      volume: this.volume,
    });
  }

  /** The page's own <video>, so pause and volume act on the player itself (YouTube keeps playing in the background). */
  private run(js: string): Promise<unknown> {
    const wc = this.win && !this.win.isDestroyed() ? this.win.webContents : undefined;
    return wc ? wc.executeJavaScript(js, true).catch(() => undefined) : Promise.resolve();
  }

  private applyVolume(): Promise<unknown> {
    return this.run(`(() => { const v = document.querySelector('video'); if (v) { v.volume = ${this.volume / 100}; v.muted = false; } })()`);
  }

  play(url: string, volume: number): void {
    if (!/^https:\/\/\S+$/i.test(url)) return;
    this.volume = Math.min(100, Math.max(0, volume));
    const win = this.ensure();
    if (this.url !== url) {
      this.url = url;
      void win.loadURL(url).catch(() => this.emit());
    } else void this.run(`document.querySelector('video')?.play()`).then(() => this.emit());
    win.webContents.setAudioMuted(false);
    this.emit();
  }

  pause(): void {
    void this.run(`document.querySelector('video')?.pause()`).then(() => setTimeout(() => this.emit(), 300));
  }

  resume(): void {
    void this.run(`document.querySelector('video')?.play()`).then(() => setTimeout(() => this.emit(), 300));
  }

  setVolume(volume: number): void {
    this.volume = Math.min(100, Math.max(0, volume));
    void this.applyVolume().then(() => this.emit());
  }

  show(): void {
    const win = this.ensure();
    if (!this.url) return;
    win.show();
    win.focus();
    this.emit();
  }

  stop(): void {
    this.url = '';
    const win = this.win;
    this.win = undefined;
    if (win && !win.isDestroyed()) win.destroy();
    this.emit();
  }

  state(): FocusMusicState {
    const wc = this.win && !this.win.isDestroyed() ? this.win.webContents : undefined;
    return { on: !!this.url, playing: !!wc && wc.isCurrentlyAudible(), title: wc?.getTitle() ?? '', shown: !!this.win?.isVisible(), volume: this.volume };
  }
}
