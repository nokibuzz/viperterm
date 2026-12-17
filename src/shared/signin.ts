/**
 * Company sign-in in the browser panel, the supported ways only:
 * - Microsoft Entra: the Mac's own SSO extension (Company Portal or Platform SSO) gives the device sign-in
 *   headers for login.microsoftonline.com, if the company allows ViperTerm (see native/entra_sso.mm);
 * - Kerberos/NTLM ("integrated authentication") for the hosts your company's Chrome or Edge policy allows;
 * - client certificates picked by that policy, or by you;
 * - sign-in apps (Company Portal, Authenticator, Okta Verify, Duo) opened when a sign-in page asks.
 * Pure functions here, so they are tested without Electron.
 */

/** Microsoft sign-in hosts that get the device headers. Nothing else does. */
export const ENTRA_HOSTS = ['login.microsoftonline.com', 'login.microsoft.com', 'login.windows.net'];
export const ENTRA_URL_FILTER = ENTRA_HOSTS.map((h) => `https://${h}/*`);

export const BUNDLE_ID = 'io.github.nokibuzz.viperterm';

export function isEntraHost(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && ENTRA_HOSTS.includes(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** Only Microsoft's own sign-in headers (x-ms-…) are added; anything else from the extension is dropped. */
export function entraHeaders(h: Record<string, unknown> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h ?? {})) if (/^x-ms-[\w-]+$/i.test(k) && typeof v === 'string' && v && !/[\r\n]/.test(v)) out[k] = v;
  return out;
}

/** Sign-in apps a page may open (after you confirm). Every other scheme from a web page is ignored. */
const APP_SCHEMES: Record<string, string> = {
  companyportal: 'Company Portal',
  msauth: 'Microsoft Authenticator',
  msauthv2: 'Microsoft Authenticator',
  msauthv3: 'Microsoft Authenticator',
  'ms-outlook': 'Outlook',
  msteams: 'Microsoft Teams',
  'com-okta-authenticator': 'Okta Verify',
  oktaverify: 'Okta Verify',
  'okta-verify': 'Okta Verify',
  duo: 'Duo',
  duomobile: 'Duo Mobile',
  zoommtg: 'Zoom',
  slack: 'Slack',
};

/** The app a link opens ("Company Portal"), or undefined when the panel must not open it. */
export function signInApp(url: string): string | undefined {
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url)?.[1]?.toLowerCase();
  return scheme ? APP_SCHEMES[scheme] : undefined;
}

export interface CertRule {
  pattern: string;
  issuerCN?: string;
  subjectCN?: string;
}

export interface CompanyPolicy {
  /** Chrome/Edge AuthServerAllowlist: hosts that may use Kerberos/NTLM. */
  authServers: string[];
  /** Chrome/Edge AutoSelectCertificateForUrls. */
  certRules: CertRule[];
  /** Which policy files they came from (for the Guide). */
  sources: string[];
}

const splitHosts = (v: unknown): string[] => (typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

/** Reads the parts of managed Chrome/Edge policies that matter for sign-in. Unknown or broken values are skipped. */
export function readCompanyPolicy(files: { source: string; json: unknown }[]): CompanyPolicy {
  const out: CompanyPolicy = { authServers: [], certRules: [], sources: [] };
  for (const f of files) {
    if (!f.json || typeof f.json !== 'object') continue;
    const p = f.json as Record<string, unknown>;
    const servers = [...splitHosts(p.AuthServerAllowlist), ...splitHosts(p.AuthServerWhitelist)].filter((h) => /^[*\w.-]+(:\d+)?$/.test(h));
    const rules = (Array.isArray(p.AutoSelectCertificateForUrls) ? p.AutoSelectCertificateForUrls : []).flatMap((r): CertRule[] => {
      try {
        const o = (typeof r === 'string' ? JSON.parse(r) : r) as { pattern?: string; filter?: { ISSUER?: { CN?: string }; SUBJECT?: { CN?: string } } };
        if (typeof o?.pattern !== 'string') return [];
        return [{ pattern: o.pattern, ...(o.filter?.ISSUER?.CN ? { issuerCN: o.filter.ISSUER.CN } : {}), ...(o.filter?.SUBJECT?.CN ? { subjectCN: o.filter.SUBJECT.CN } : {}) }];
      } catch {
        return [];
      }
    });
    if (servers.length || rules.length) out.sources.push(f.source);
    out.authServers.push(...servers);
    out.certRules.push(...rules);
  }
  out.authServers = [...new Set(out.authServers)];
  return out;
}

/** Chrome's URL pattern for AutoSelectCertificateForUrls: "https://[*.]example.com", "[*.]example.com", "example.com". */
export function patternMatches(pattern: string, url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const m = /^(?:(https?):\/\/)?(\[\*\.\])?([^/:]+)(?::(\d+))?/.exec(pattern.trim());
  if (!m) return false;
  const [, scheme, any, host, port] = m;
  if (scheme && `${scheme}:` !== u.protocol) return false;
  if (port && port !== (u.port || (u.protocol === 'https:' ? '443' : '80'))) return false;
  const h = u.hostname.toLowerCase();
  const want = host.toLowerCase();
  if (want === '*') return true;
  return h === want || (!!any && h.endsWith(`.${want}`));
}

export interface CertLike {
  subjectName: string;
  issuerName: string;
  subject?: { commonName?: string };
  issuer?: { commonName?: string };
}

/** The certificate the company policy picks for this URL, if any. */
export function policyCert<T extends CertLike>(rules: CertRule[], url: string, list: T[]): T | undefined {
  for (const r of rules) {
    if (!patternMatches(r.pattern, url)) continue;
    const hit = list.find((c) => (!r.issuerCN || (c.issuer?.commonName ?? c.issuerName) === r.issuerCN) && (!r.subjectCN || (c.subject?.commonName ?? c.subjectName) === r.subjectCN));
    if (hit) return hit;
  }
  return undefined;
}

/** What to ask IT for, when Microsoft sign-in in the panel needs the Mac's SSO extension. */
export const IT_REQUEST = `Please allow ViperTerm to use the Microsoft Enterprise SSO plug-in on my Mac: add the bundle ID ${BUNDLE_ID} to AppAllowList in the Enterprise SSO plug-in profile (extension com.microsoft.CompanyPortalMac.ssoextension). ViperTerm asks the plug-in for the browser sign-in headers (get_sso_cookies, the same request Firefox makes) and sends them only to login.microsoftonline.com.`;
