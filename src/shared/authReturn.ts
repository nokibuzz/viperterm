/**
 * Return to the page you asked for after a sign-in. Many sign-in flows end on a dashboard instead of the
 * page that sent you there. When the browser leaves for a sign-in (another origin, or a login path on the
 * same one) and then settles on the target's origin at another page, go to the target once.
 */
export interface AuthReturnState {
  target: string;
  at: number;
  leftForSignIn: boolean;
  retried: boolean;
}

const LOGIN_PATH = /\/(login|logon|signin|sign_in|sign-in|users\/sign_in|auth|sso|oauth2?|saml|adfs|idp|openid-connect)(\/|$|\?)/i;
const EXPIRE_MS = 10 * 60 * 1000;

const parse = (u: string) => {
  try {
    return new URL(u);
  } catch {
    return undefined;
  }
};

export function startAuthReturn(target: string, now: number): AuthReturnState {
  return { target, at: now, leftForSignIn: false, retried: false };
}

/** What to do after the browser settled on `url`: keep watching, stop, or load the target again. */
export function onSettled(state: AuthReturnState | undefined, url: string, now: number): { state?: AuthReturnState; reload?: string } {
  if (!state || state.retried || now - state.at > EXPIRE_MS) return {};
  const t = parse(state.target);
  const u = parse(url);
  if (!t || !u) return { state };
  const samePage = u.origin === t.origin && u.pathname.replace(/\/$/, '') === t.pathname.replace(/\/$/, '');
  if (samePage) return {};
  if (u.origin !== t.origin || LOGIN_PATH.test(u.pathname)) return { state: { ...state, leftForSignIn: true } };
  if (state.leftForSignIn) return { state: { ...state, retried: true }, reload: state.target };
  // Same origin, another page, no sign-in seen: you navigated yourself. Stop watching.
  return {};
}

/** A server redirect on the way (302 to a sign-in page): it never settles, but it counts as leaving. */
export function onRedirect(state: AuthReturnState | undefined, url: string): AuthReturnState | undefined {
  if (!state || state.retried) return state;
  const t = parse(state.target);
  const u = parse(url);
  if (!t || !u) return state;
  return u.origin !== t.origin || LOGIN_PATH.test(u.pathname) ? { ...state, leftForSignIn: true } : state;
}

/**
 * The page to hand to another browser. On a sign-in page of a flow you started, that is the page you asked
 * for: the sign-in URL itself is useless elsewhere, and the other browser has its own session.
 */
export function externalTarget(state: AuthReturnState | undefined, url: string, now: number): string {
  if (!state || now - state.at > EXPIRE_MS) return url;
  const t = parse(state.target);
  const u = parse(url);
  if (!t || !u) return url;
  const onSignIn = u.origin !== t.origin || LOGIN_PATH.test(u.pathname);
  return onSignIn ? state.target : url;
}
