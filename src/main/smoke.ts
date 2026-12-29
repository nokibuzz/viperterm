import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * Only for VIPERTERM_SMOKE runs: a local site with a sign-in that ends on the dashboard, not on the page
 * you asked for. 127.0.0.1 and localhost are two origins on the same port, like an app and its SSO.
 */
export function startSmokeServer(): Promise<number> {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
      const signedIn = /(^|;\s*)vt_session=1/.test(req.headers.cookie ?? '');
      const html = (title: string, body: string) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><title>${title}</title><body style="font:16px sans-serif;padding:24px">${body}</body>`);
      };
      if (url.pathname === '/release') {
        // A newer release, for the update button. The smoke run never downloads it.
        const name = 'https://github.com/nokibuzz/viperterm/releases/download/v99.0.0/ViperTerm-99.0.0-universal.zip';
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ tag_name: 'v99.0.0', assets: [{ browser_download_url: name, digest: `sha256:${'0'.repeat(64)}`, size: 1 }] }));
      }
      if (url.pathname.startsWith('/app/')) {
        if (!signedIn) {
          // Same-origin sign-in on 127.0.0.1, cross-origin SSO on localhost.
          const login = url.hostname === 'localhost' ? `http://127.0.0.1:${port()}/sso?back=${encodeURIComponent(`http://localhost:${port()}/callback`)}` : '/users/sign_in';
          res.writeHead(302, { location: login });
          return res.end();
        }
        return html(`ok ${url.pathname.slice(5)}`, `<h1>${url.pathname}</h1><p>${url.search}</p>`);
      }
      if (url.pathname === '/users/sign_in') {
        // Signs you in and then, like many real flows, forgets where you were going.
        res.writeHead(302, { 'set-cookie': 'vt_session=1; Path=/', location: '/' });
        return res.end();
      }
      if (url.pathname.startsWith('/adfs/')) {
        // A company sign-in that refuses embedded browsers (synthetic, like Entra Conditional Access).
        return html('Sign in', '<h1>Sign in</h1><p>AADSTS53003: Access has been blocked by Conditional Access policies. The access policy does not allow token issuance.</p>');
      }
      if (url.pathname === '/sso') {
        res.writeHead(302, { location: url.searchParams.get('back') ?? '/' });
        return res.end();
      }
      if (url.pathname === '/callback') {
        res.writeHead(302, { 'set-cookie': 'vt_session=1; Path=/', location: '/' });
        return res.end();
      }
      return html('dashboard', '<h1>Dashboard</h1>');
    });
    const port = () => (server.address() as AddressInfo).port;
    server.listen(0, '127.0.0.1', () => resolve(port()));
  });
}
