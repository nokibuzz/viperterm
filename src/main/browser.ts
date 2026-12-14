import { BrowserWindow, shell, WebContentsView } from 'electron';
import type { Bounds, BrowserState } from '../shared/types.js';

const PARTITION = 'persist:viperterm-browser';
const isWeb = (url: string) => /^https?:\/\//i.test(url);

/**
 * The side browser: a real Chromium view (not an iframe, which most sites refuse). It has its own
 * cookie store, no access to ViperTerm, and loads only http and https.
 */
export class SideBrowser {
  private view?: WebContentsView;
  private visible = false;

  constructor(private win: BrowserWindow) {}

  private ensure(): WebContentsView {
    if (this.view) return this.view;
    const view = new WebContentsView({ webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false } });
    const wc = view.webContents;
    const send = () => {
      if (this.win.isDestroyed()) return;
      const state: BrowserState = { url: wc.getURL(), title: wc.getTitle(), loading: wc.isLoading(), canGoBack: wc.navigationHistory.canGoBack(), canGoForward: wc.navigationHistory.canGoForward() };
      this.win.webContents.send('browser:state', state);
    };
    for (const ev of ['did-start-loading', 'did-stop-loading', 'did-navigate', 'did-navigate-in-page', 'page-title-updated'] as const) wc.on(ev as 'did-start-loading', send);
    wc.on('will-navigate', (e, url) => {
      if (!isWeb(url)) e.preventDefault();
    });
    // Pop-ups (sign-in windows) open as small windows with the same cookie store; other schemes go to the OS.
    wc.setWindowOpenHandler(({ url }) => {
      if (!isWeb(url)) {
        void shell.openExternal(url);
        return { action: 'deny' };
      }
      return { action: 'allow', overrideBrowserWindowOptions: { width: 900, height: 700, webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false } } };
    });
    this.view = view;
    return view;
  }

  show(bounds: Bounds): void {
    const view = this.ensure();
    if (!this.visible) {
      this.win.contentView.addChildView(view);
      this.visible = true;
    }
    view.setBounds({ x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.max(0, Math.round(bounds.width)), height: Math.max(0, Math.round(bounds.height)) });
  }

  hide(): void {
    if (this.view && this.visible) this.win.contentView.removeChildView(this.view);
    this.visible = false;
  }

  navigate(url: string): void {
    if (!isWeb(url)) return;
    void this.ensure().webContents.loadURL(url).catch(() => {});
  }

  back(): void {
    this.view?.webContents.navigationHistory.goBack();
  }

  forward(): void {
    this.view?.webContents.navigationHistory.goForward();
  }

  reload(): void {
    this.view?.webContents.reload();
  }

  openExternal(): void {
    const url = this.view?.webContents.getURL();
    if (url && isWeb(url)) void shell.openExternal(url);
  }

  destroy(): void {
    this.hide();
    this.view?.webContents.close();
    this.view = undefined;
  }
}
