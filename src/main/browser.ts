import { BrowserWindow, shell, WebContentsView } from 'electron';
import { externalTarget, onRedirect, onSettled, startAuthReturn, type AuthReturnState } from '../shared/authReturn.js';
import { ssoBlock } from '../shared/sso.js';
import { openSignInApp } from './signin.js';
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
  private auth?: AuthReturnState;
  private settleTimer?: NodeJS.Timeout;
  /** The last main-frame load that failed, shown with "open elsewhere" actions. */
  private error?: { url: string; code: number; text: string };
  /** The sign-in provider refused this embedded browser. */
  private sso?: BrowserState['sso'];

  constructor(
    private win: BrowserWindow,
    private rules: { openOutside: (url: string) => void; external: (url: string) => boolean } = { openOutside: (u) => void shell.openExternal(u), external: () => false },
  ) {}

  /** Reads the visible text of a loaded page and names a refused sign-in. Text stays in this process. */
  private async checkSignIn(wc: Electron.WebContents, send: () => void): Promise<void> {
    const url = wc.getURL();
    if (!isWeb(url)) return;
    const text = (await wc.executeJavaScript(`(document.title + "\\n" + (document.body ? document.body.innerText : "")).slice(0, 20000)`, false).catch(() => '')) as string;
    if (wc.getURL() !== url) return;
    const b = ssoBlock(url, typeof text === 'string' ? text : '');
    const next = b ? { ...b, requested: externalTarget(this.auth, url, Date.now()) } : undefined;
    if (JSON.stringify(next) !== JSON.stringify(this.sso)) {
      this.sso = next;
      send();
    }
  }

  private ensure(): WebContentsView {
    if (this.view) return this.view;
    const view = new WebContentsView({ webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false } });
    const wc = view.webContents;
    const send = () => {
      if (this.win.isDestroyed()) return;
      this.win.webContents.send('browser:state', this.state());
    };
    wc.on('did-start-navigation', (_e, _url, _inPage, isMain) => {
      if (isMain) {
        this.error = undefined;
        this.sso = undefined;
      }
    });
    wc.on('did-stop-loading', () => void this.checkSignIn(wc, send));
    wc.on('did-fail-load', (_e, code, text, url, isMain) => {
      // -3 is an aborted load (a redirect or a new navigation), not a failure.
      if (!isMain || code === -3) return;
      this.error = { url: externalTarget(this.auth, url, Date.now()), code, text };
      send();
    });
    for (const ev of ['did-start-loading', 'did-stop-loading', 'did-navigate', 'did-navigate-in-page', 'page-title-updated'] as const) wc.on(ev as 'did-start-loading', send);
    // After a sign-in, come back to the page you asked for (once), when the flow ends somewhere else.
    const settle = () => {
      clearTimeout(this.settleTimer);
      this.settleTimer = setTimeout(() => {
        const r = onSettled(this.auth, wc.getURL(), Date.now());
        this.auth = r.state;
        if (r.reload) void wc.loadURL(r.reload).catch(() => {});
      }, 900);
    };
    wc.on('did-redirect-navigation', (_e, url) => {
      this.auth = onRedirect(this.auth, url);
    });
    wc.on('did-navigate', settle);
    wc.on('did-stop-loading', settle);
    // Other schemes: only sign-in apps (Company Portal, Authenticator, Okta Verify…), after you say yes.
    wc.on('will-navigate', (e, url) => {
      if (isWeb(url)) return;
      e.preventDefault();
      void openSignInApp(this.win, url);
    });
    // Pop-ups (sign-in windows) open as small windows with the same cookie store.
    wc.setWindowOpenHandler(({ url }) => {
      if (!isWeb(url)) {
        void openSignInApp(this.win, url);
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
    // A host set to "always open outside" (company sign-in that works only in Chrome or Edge).
    if (this.rules.external(url)) return this.rules.openOutside(url);
    this.auth = startAuthReturn(url, Date.now());
    void this.ensure().webContents.loadURL(url).catch(() => {});
  }

  state(): BrowserState {
    const wc = this.view?.webContents;
    if (!wc) return { url: '', title: '', loading: false, canGoBack: false, canGoForward: false };
    const url = wc.getURL();
    const target = externalTarget(this.auth, url, Date.now());
    return {
      url,
      title: wc.getTitle(),
      loading: wc.isLoading(),
      canGoBack: wc.navigationHistory.canGoBack(),
      canGoForward: wc.navigationHistory.canGoForward(),
      ...(target !== url ? { requested: target } : {}),
      ...(this.error ? { error: this.error } : {}),
      ...(this.sso ? { sso: this.sso } : {}),
    };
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

  /** Opens the page in the default browser; on a sign-in page, the page you asked for. */
  openExternal(): void {
    const s = this.state();
    const url = s.sso?.requested ?? s.error?.url ?? s.requested ?? s.url;
    if (url && isWeb(url)) this.rules.openOutside(url);
  }

  destroy(): void {
    clearTimeout(this.settleTimer);
    this.hide();
    this.view?.webContents.close();
    this.view = undefined;
  }
}
