/**
 * Company sign-in in the browser panel. Some providers allow only browsers they trust (a managed or
 * compliant device, Chrome or Edge with the company's extension, no embedded browsers). That is the
 * provider's rule: ViperTerm does not get around it (no fake browser name, no copied cookies). It names
 * the block, so you can open the page you asked for in a browser that works, and tell the service owner.
 */

/** Hosts of sign-in providers. A block message counts on these; elsewhere only a clear browser message does. */
const IDP_HOST = /(^|\.)(login\.microsoftonline\.com|login\.microsoft\.com|login\.windows\.net|login\.live\.com|accounts\.google\.com|okta\.com|oktapreview\.com|okta-emea\.com|auth0\.com|onelogin\.com|pingone\.com|pingone\.eu|pingidentity\.com|duosecurity\.com|jumpcloud\.com|id\.atlassian\.com)$/i;
const IDP_PATH = /\/(adfs|saml2?|sso|oauth2?|openid-connect|auth\/realms)\//i;

interface Rule {
  test: RegExp;
  reason: string;
  /** Only on a sign-in provider's page. */
  idpOnly?: boolean;
}

const RULES: Rule[] = [
  { test: /AADSTS53000\b/, reason: 'the sign-in needs a compliant (managed) device and a browser that can prove it' },
  { test: /AADSTS53001\b/, reason: 'the sign-in needs a domain-joined device' },
  { test: /AADSTS530003\b|AADSTS530033\b/, reason: 'the sign-in needs a managed device' },
  { test: /AADSTS53003\b/, reason: 'Conditional Access blocked this sign-in (often: this browser or app is not allowed)' },
  { test: /AADSTS50097\b/, reason: 'the sign-in needs device authentication' },
  { test: /AADSTS50199\b/, reason: 'the sign-in asks for a confirmation this embedded browser cannot give' },
  { test: /You can.?t get there from here|does(?:n.?t| not) meet the criteria to access this resource|device (?:is )?(?:required to be )?(?:managed|compliant)/i, reason: 'the company allows this sign-in only from a managed device or an approved browser', idpOnly: true },
  { test: /disallowed_useragent|This browser or app may not be secure/i, reason: 'Google does not allow sign-in from embedded browsers' },
  { test: /device (?:trust|assurance)/i, reason: 'the sign-in needs a trusted device (device assurance)', idpOnly: true },
  { test: /(?:unsupported|not (?:a )?supported) (?:web )?browser|browser (?:is|isn.?t) (?:not )?supported|embedded browsers? (?:is|are) not (?:supported|allowed)|use a supported browser/i, reason: 'the site does not support this embedded browser' },
  { test: /pregleda(?:č|c) (?:nije|ni) podr(?:ž|z)an|nije podr(?:ž|z)an(?:o)? (?:u )?(?:ovom |ugra(?:đ|dj)enom )?pregleda/i, reason: 'the site does not support this embedded browser' },
];

export interface SsoBlock {
  provider: string;
  code?: string;
  reason: string;
}

/** The provider and reason when a page says the sign-in refuses this browser; undefined otherwise. */
export function ssoBlock(url: string, text: string): SsoBlock | undefined {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return undefined;
  }
  const idp = IDP_HOST.test(u.hostname) || IDP_PATH.test(u.pathname);
  const body = text.slice(0, 20_000);
  for (const r of RULES) {
    if (r.idpOnly && !idp) continue;
    const m = r.test.exec(body);
    if (!m) continue;
    const code = /AADSTS\d{5,6}/.exec(body)?.[0] ?? (/disallowed_useragent/.test(body) ? 'disallowed_useragent' : undefined);
    return { provider: u.hostname, ...(code ? { code } : {}), reason: r.reason };
  }
  return undefined;
}

/** A short report for the service owner: what was asked, which provider refused, and the code. No cookies, no tokens. */
export function ssoReport(b: SsoBlock & { requested: string }, app: { version: string; electron: string }, entra?: string): string {
  const host = (() => {
    try {
      return new URL(b.requested).host;
    } catch {
      return b.requested;
    }
  })();
  return [
    `Sign-in to ${host} is refused in ViperTerm's embedded browser.`,
    `Provider: ${b.provider}${b.code ? ` · code ${b.code}` : ''}`,
    `Reason shown: ${b.reason}`,
    `Client: ViperTerm ${app.version}, Electron ${app.electron} (Chromium), embedded view with its own cookie store.`,
    ...(entra ? [`Mac SSO extension (Microsoft Enterprise SSO plug-in): ${entra}`] : []),
    'Question for the service owner: is there an approved way to sign in from an embedded browser (or a separate web session for this app)? Otherwise we open the page in Chrome.',
  ].join('\n');
}
