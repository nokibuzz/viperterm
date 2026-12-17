import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, shell, type Certificate, type Session } from 'electron';
import { ENTRA_URL_FILTER, entraHeaders, policyCert, readCompanyPolicy, signInApp, type CompanyPolicy } from '../shared/signin.js';
import type { SignInStatus } from '../shared/types.js';

interface EntraModule {
  available(): boolean;
  headers(url: string, cb: (err: string | null, headers: Record<string, string> | null) => void): void;
}

/** The native module (macOS): asks the Mac's Microsoft SSO extension for the device sign-in headers. */
class EntraSso {
  private mod?: EntraModule;
  loadError?: string;
  private availableAt = 0;
  private availableValue = false;
  last?: SignInStatus['entra']['last'];

  constructor() {
    if (process.platform !== 'darwin') {
      this.loadError = 'macOS only';
      return;
    }
    const file = join(__dirname, '..', 'native', 'entra_sso.node');
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      this.mod = existsSync(file) || file.includes('.asar') ? (require(file) as EntraModule) : undefined;
      if (!this.mod) this.loadError = 'not built (npm run build on a Mac with Xcode tools)';
    } catch (e) {
      this.loadError = (e as Error).message.split('\n')[0];
    }
  }

  /** Cached for a minute: asking is cheap, but every sign-in request would ask. */
  available(): boolean {
    if (!this.mod) return false;
    if (Date.now() - this.availableAt > 60_000) {
      try {
        this.availableValue = this.mod.available();
      } catch {
        this.availableValue = false;
      }
      this.availableAt = Date.now();
    }
    return this.availableValue;
  }

  headers(url: string, timeoutMs = 4000): Promise<Record<string, string>> {
    const mod = this.mod;
    if (!mod || !this.available()) return Promise.resolve({});
    return new Promise((resolve) => {
      let done = false;
      const finish = (h: Record<string, string>, error?: string) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        // Names only, never the values: they are credentials.
        this.last = { at: new Date().toISOString(), ok: !error, headers: Object.keys(h), ...(error ? { error } : {}) };
        resolve(h);
      };
      const timer = setTimeout(() => finish({}, `no answer from the SSO extension in ${timeoutMs / 1000} s`), timeoutMs);
      try {
        mod.headers(url, (err, h) => (err ? finish({}, err) : finish(entraHeaders(h))));
      } catch (e) {
        finish({}, (e as Error).message);
      }
    });
  }
}

/** Managed Chrome and Edge policies on this Mac (what IT set for the company's browsers). */
function companyPolicy(): CompanyPolicy {
  if (process.platform !== 'darwin') return readCompanyPolicy([]);
  const user = (() => {
    try {
      return userInfo().username;
    } catch {
      return '';
    }
  })();
  const files = ['com.google.Chrome', 'com.microsoft.Edge'].flatMap((id) => [`/Library/Managed Preferences/${id}.plist`, ...(user ? [`/Library/Managed Preferences/${user}/${id}.plist`] : [])]);
  return readCompanyPolicy(
    files.filter((f) => existsSync(f)).flatMap((f) => {
      try {
        return [{ source: f, json: JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', f], { encoding: 'utf8', timeout: 3000 })) }];
      } catch {
        return [];
      }
    }),
  );
}

export interface SignInOptions {
  /** Use the Mac's Microsoft SSO extension (setting browser.entraSso). */
  entraEnabled: () => boolean;
  /** Your own Kerberos/NTLM hosts (setting browser.integratedAuth). */
  integratedAuth: () => string[];
}

/**
 * Company sign-in support for the panel's session (and its sign-in pop-ups, which share it). Installed once.
 * Returns a function for the current status.
 */
export function installSignIn(ses: Session, opts: SignInOptions): { status: () => SignInStatus; refresh: () => void } {
  const entra = new EntraSso();
  let policy = companyPolicy();
  const applyIntegratedAuth = () => {
    const hosts = [...new Set([...policy.authServers, ...opts.integratedAuth()])];
    // Kerberos/NTLM only for these hosts: what Chrome does with the same company policy.
    ses.allowNTLMCredentialsForDomains(hosts.join(','));
    return hosts;
  };
  let hosts = applyIntegratedAuth();

  // Device sign-in headers, only on Microsoft's sign-in hosts, only for page and frame loads.
  ses.webRequest.onBeforeSendHeaders({ urls: ENTRA_URL_FILTER }, (details, callback) => {
    if (!opts.entraEnabled() || (details.resourceType !== 'mainFrame' && details.resourceType !== 'subFrame')) return callback({});
    void entra.headers(details.url).then((h) => (Object.keys(h).length ? callback({ requestHeaders: { ...details.requestHeaders, ...h } }) : callback({})));
  });

  // Client certificates: the company policy's pick, the only one, or yours (remembered until you quit).
  const picked = new Map<string, string>();
  app.on('select-client-certificate', (event, wc, url, list, callback) => {
    if (!wc || wc.session !== ses || !list.length) return;
    event.preventDefault();
    const origin = (() => {
      try {
        return new URL(url).origin;
      } catch {
        return url;
      }
    })();
    const byPolicy = policyCert(policy.certRules, url, list);
    if (byPolicy) return callback(byPolicy);
    const remembered = list.find((c) => c.fingerprint === picked.get(origin));
    if (remembered) return callback(remembered);
    if (list.length === 1) return callback(list[0]);
    const win = BrowserWindow.fromWebContents(wc) ?? BrowserWindow.getFocusedWindow() ?? undefined;
    const label = (c: Certificate) => `${c.subject?.commonName || c.subjectName} · issued by ${c.issuer?.commonName || c.issuerName} · until ${new Date(c.validExpiry * 1000).toISOString().slice(0, 10)}`;
    const choose = { type: 'question' as const, message: `${new URL(url).host} asks for a certificate`, detail: 'Pick the one your company gave this Mac. ViperTerm remembers it until you quit.', buttons: [...list.map(label), 'Cancel'], cancelId: list.length };
    void (win ? dialog.showMessageBox(win, choose) : dialog.showMessageBox(choose)).then((r) => {
      const cert = list[r.response];
      if (!cert) return callback();
      picked.set(origin, cert.fingerprint);
      callback(cert);
    });
  });

  return {
    status: () => ({
      entra: {
        enabled: opts.entraEnabled(),
        module: entra.loadError ? 'missing' : 'ok',
        ...(entra.loadError ? { detail: entra.loadError } : {}),
        available: entra.available(),
        ...(entra.last ? { last: entra.last } : {}),
      },
      integratedAuth: hosts,
      certRules: policy.certRules.length,
      policySources: policy.sources,
    }),
    refresh: () => {
      policy = companyPolicy();
      hosts = applyIntegratedAuth();
    },
  };
}

/**
 * A sign-in page wants to open an app (Company Portal to register this Mac, Authenticator, Okta Verify).
 * Only those apps, and only after you say yes; any other scheme from a web page is ignored.
 */
export async function openSignInApp(win: BrowserWindow | undefined, url: string): Promise<void> {
  const appName = signInApp(url);
  if (!appName) return;
  const opts = { type: 'question' as const, message: `Open ${appName}?`, detail: `The sign-in page asks to open ${appName} (${url.split(':')[0]}:).`, buttons: ['Open', 'Cancel'], defaultId: 0, cancelId: 1 };
  const r = await (win ? dialog.showMessageBox(win, opts) : dialog.showMessageBox(opts));
  if (r.response === 0) await shell.openExternal(url);
}
