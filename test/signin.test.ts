import { describe, expect, it } from 'vitest';
import { BUNDLE_ID, entraHeaders, isEntraHost, IT_REQUEST, patternMatches, policyCert, readCompanyPolicy, signInApp } from '../src/shared/signin.js';

describe('Microsoft sign-in with the Mac SSO extension', () => {
  it('adds headers only on Microsoft sign-in hosts over https', () => {
    expect(isEntraHost('https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=x')).toBe(true);
    expect(isEntraHost('https://login.microsoft.com/x')).toBe(true);
    expect(isEntraHost('http://login.microsoftonline.com/x')).toBe(false);
    expect(isEntraHost('https://login.microsoftonline.com.attacker.test/x')).toBe(false);
    expect(isEntraHost('https://gitlab.acme.example/users/auth/saml')).toBe(false);
  });

  it('keeps only x-ms- headers from the extension, without line breaks', () => {
    expect(entraHeaders({ 'x-ms-RefreshTokenCredential': 'a.b.c', 'x-ms-DeviceCredential': 'd', Cookie: 'evil=1', 'x-ms-bad': 'a\r\nb', 'x-ms-num': 5 as never })).toEqual({ 'x-ms-RefreshTokenCredential': 'a.b.c', 'x-ms-DeviceCredential': 'd' });
    expect(entraHeaders(null)).toEqual({});
  });

  it('the request for IT names the bundle id and the plug-in', () => {
    expect(IT_REQUEST).toContain(BUNDLE_ID);
    expect(IT_REQUEST).toContain('AppAllowList');
    expect(IT_REQUEST).toContain('login.microsoftonline.com');
  });
});

describe('sign-in apps a page may open', () => {
  it('names Company Portal, Authenticator, Okta Verify and Duo; ignores the rest', () => {
    expect(signInApp('companyportal://enrollment')).toBe('Company Portal');
    expect(signInApp('msauthv2://x')).toBe('Microsoft Authenticator');
    expect(signInApp('com-okta-authenticator:/deviceChallenge?x')).toBe('Okta Verify');
    expect(signInApp('duo://x')).toBe('Duo');
    expect(signInApp('file:///etc/passwd')).toBeUndefined();
    expect(signInApp('javascript:alert(1)')).toBeUndefined();
    expect(signInApp('smb://server/share')).toBeUndefined();
    expect(signInApp('vnc://host')).toBeUndefined();
  });
});

describe('company browser policy (managed Chrome/Edge)', () => {
  const policy = readCompanyPolicy([
    { source: '/Library/Managed Preferences/com.google.Chrome.plist', json: { AuthServerAllowlist: '*.corp.acme.example, sso.acme.example', AutoSelectCertificateForUrls: ['{"pattern":"https://[*.]acme.example","filter":{"ISSUER":{"CN":"Acme Device CA"}}}', 'not json', { pattern: 'vpn.acme.example', filter: { SUBJECT: { CN: 'dev-mac-42' } } }] } },
    { source: '/Library/Managed Preferences/com.microsoft.Edge.plist', json: { AuthServerWhitelist: 'sso.acme.example,bad host!' } },
    { source: 'empty', json: {} },
  ]);

  it('reads Kerberos hosts and certificate rules, skipping broken values', () => {
    expect(policy.authServers).toEqual(['*.corp.acme.example', 'sso.acme.example']);
    expect(policy.certRules).toEqual([
      { pattern: 'https://[*.]acme.example', issuerCN: 'Acme Device CA' },
      { pattern: 'vpn.acme.example', subjectCN: 'dev-mac-42' },
    ]);
    expect(policy.sources).toEqual(['/Library/Managed Preferences/com.google.Chrome.plist', '/Library/Managed Preferences/com.microsoft.Edge.plist']);
  });

  it('matches Chrome URL patterns', () => {
    expect(patternMatches('https://[*.]acme.example', 'https://gitlab.acme.example/x')).toBe(true);
    expect(patternMatches('https://[*.]acme.example', 'https://acme.example/')).toBe(true);
    expect(patternMatches('https://[*.]acme.example', 'http://gitlab.acme.example/')).toBe(false);
    expect(patternMatches('acme.example', 'https://gitlab.acme.example/')).toBe(false);
    expect(patternMatches('[*.]acme.example', 'https://evilacme.example/')).toBe(false);
    expect(patternMatches('https://vpn.acme.example:8443', 'https://vpn.acme.example:8443/x')).toBe(true);
    expect(patternMatches('https://vpn.acme.example:8443', 'https://vpn.acme.example/x')).toBe(false);
  });

  it('picks the certificate the policy names', () => {
    const certs = [
      { subjectName: 'me@acme.example', issuerName: 'Personal CA', subject: { commonName: 'me' }, issuer: { commonName: 'Personal CA' } },
      { subjectName: 'dev-mac-42', issuerName: 'Acme Device CA', subject: { commonName: 'dev-mac-42' }, issuer: { commonName: 'Acme Device CA' } },
    ];
    expect(policyCert(policy.certRules, 'https://gitlab.acme.example/', certs)?.subjectName).toBe('dev-mac-42');
    expect(policyCert(policy.certRules, 'https://other.example/', certs)).toBeUndefined();
  });
});
