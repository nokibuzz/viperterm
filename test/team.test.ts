import { describe, expect, it } from 'vitest';
import { externalTarget, onRedirect, startAuthReturn } from '../src/shared/authReturn.js';
import { componentsFor, linksFor, normalizeEnvs } from '../src/shared/envs.js';
import { applyProfile, diffProfile, effectiveEnvs, exportProfile, parseProfile, profileForFolder, revertProfile, validTemplate } from '../src/shared/profiles.js';
import { judgeVersion } from '../src/main/inbox.js';
import { applyEvent, emptyInbox, failingSources } from '../src/renderer/inbox.js';

const team = {
  kind: 'viperterm-profile',
  format: 1,
  id: 'payments',
  name: 'Payments team',
  revision: 3,
  environments: {
    list: [{ name: 'dev', vars: { argo: 'https://argo-a.example.com' } }, { name: 'prod', vars: { argo: 'https://argo-a.example.com' } }, { name: 'dev.eu', vars: { argo: 'https://argo-b.example.com' } }],
    components: [
      { name: 'web-app', envs: ['dev', 'prod'] },
      { name: 'batch-worker', envs: ['dev.eu'] },
    ],
    links: [
      { name: 'Argo CD', url: '{argo}/applications/{env}/{component}' },
      { name: 'Repo', url: 'https://gitlab.example.com/team/{component}' },
    ],
  },
  links: [{ name: 'Board', url: 'https://jira.example.com/board/1' }],
};

describe('team profiles', () => {
  it('reads a profile and limits components to their environments', () => {
    const { profile, errors } = parseProfile(JSON.stringify(team));
    expect(errors).toEqual([]);
    const envs = effectiveEnvs(normalizeEnvs({}), profile);
    expect(componentsFor(envs, 'dev').map((c) => c.name)).toEqual(['web-app']);
    expect(componentsFor(envs, 'dev.eu').map((c) => c.name)).toEqual(['batch-worker']);
    expect(linksFor(envs, 'prod', 'web-app').map((l) => l.url)).toEqual(['https://argo-a.example.com/applications/prod/web-app', 'https://gitlab.example.com/team/web-app']);
    expect(linksFor(envs, 'dev', 'batch-worker')).toEqual([]);
  });
  it('drops secrets, commands and bad URLs, and says so', () => {
    const bad = { ...team, devInbox: { command: 'rm -rf ~' }, environments: { ...team.environments, list: [{ name: 'dev', vars: { argoToken: 'abc', host: 'x' } }], links: [...team.environments.links, { name: 'Evil', url: 'javascript:alert(1)' }] } };
    const { profile, warnings } = parseProfile(JSON.stringify(bad));
    expect(profile?.environments.list[0].vars).toEqual({ host: 'x' });
    expect(profile?.environments.links.map((l) => l.name)).toEqual(['Argo CD', 'Repo']);
    expect(JSON.stringify(profile)).not.toContain('rm -rf');
    expect(warnings.join('\n')).toMatch(/devInbox[\s\S]*argoToken[\s\S]*Evil/);
  });
  it('refuses a newer format and files that are not profiles', () => {
    expect(parseProfile(JSON.stringify({ ...team, format: 9 })).errors[0]).toContain('newer ViperTerm');
    expect(parseProfile('{"environments":{}}').errors[0]).toContain('Not a ViperTerm profile');
    expect(parseProfile('nope').errors[0]).toContain('Not valid JSON');
  });
  it('shows what an import changes, and importing again changes nothing', () => {
    const p1 = parseProfile(JSON.stringify(team)).profile!;
    const stored = applyProfile([], p1, 't1');
    const again = diffProfile(stored[0], p1);
    expect(again.same).toBe(true);
    const p2 = parseProfile(JSON.stringify({ ...team, revision: 4, environments: { ...team.environments, components: [team.environments.components[0], { name: 'audit-api', envs: ['prod'] }] } })).profile!;
    const d = diffProfile(stored[0], p2);
    expect(d.components).toEqual({ added: ['audit-api'], removed: ['batch-worker'], changed: [] });
    const replaced = applyProfile(stored, p2, 't2');
    expect(replaced).toHaveLength(1);
    expect(replaced[0].revision).toBe(4);
    expect(replaced[0].previous?.revision).toBe(3);
    expect(revertProfile(replaced, 'payments', 't3')[0].revision).toBe(3);
  });
  it('exports without personal data and reads its own export back', () => {
    const own = normalizeEnvs({ list: ['dev'], components: ['api'], links: [{ name: 'App', url: 'https://{component}.{env}.example.com' }] });
    const out = exportProfile({ id: 'mine', name: 'Mine' }, own);
    expect(parseProfile(JSON.stringify(out)).profile?.environments.links).toHaveLength(1);
    expect(JSON.stringify(out)).not.toMatch(/bookmarks|devInbox|skillPacks/);
  });
  it('picks a profile by folder', () => {
    const p = { ...parseProfile(JSON.stringify(team)).profile!, folders: ['payments-'] };
    expect(profileForFolder([p], '/Users/a/work/payments-dashboard')?.id).toBe('payments');
    expect(profileForFolder([p], '/Users/a/other')).toBeUndefined();
  });
  it('checks URL templates', () => {
    expect(validTemplate('https://a.example.com/{env}')).toBe(true);
    expect(validTemplate('{argoBase}/applications/{app}')).toBe(true);
    expect(validTemplate('ftp://x/{env}')).toBe(false);
  });
});

describe('open elsewhere after a sign-in redirect', () => {
  it('hands the page you asked for to the default browser, not the sign-in page', () => {
    let s = startAuthReturn('https://gitlab.example.com/group/p/-/merge_requests/42', 0);
    s = onRedirect(s, 'https://login.microsoftonline.com/x/oauth2/authorize')!;
    expect(externalTarget(s, 'https://login.microsoftonline.com/x/oauth2/authorize', 1000)).toBe('https://gitlab.example.com/group/p/-/merge_requests/42');
    expect(externalTarget(s, 'https://gitlab.example.com/group/p/-/merge_requests/42', 2000)).toBe('https://gitlab.example.com/group/p/-/merge_requests/42');
    expect(externalTarget(undefined, 'https://a.example.com/x', 0)).toBe('https://a.example.com/x');
  });
});

describe('Dev Inbox compatibility', () => {
  it('accepts a Dev Inbox with the commands ViperTerm needs', () => {
    expect(judgeVersion(0, '{"name":"dev-inbox","version":"0.2.0","commands":["events","wizard","doctor"]}\n', '')).toMatchObject({ ok: true, version: '0.2.0' });
  });
  it('explains an old checkout', () => {
    const old = judgeVersion(1, '', "TypeError [ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL]: Unexpected argument 'version'");
    expect(old.ok).toBe(false);
    expect(old.detail).toContain('older Dev Inbox');
    expect(judgeVersion(0, '{"name":"dev-inbox","version":"0.1.0","commands":["events"]}', '').detail).toContain('no wizard, doctor');
  });
  it('shows a failing source from the stream', () => {
    let s = applyEvent(emptyInbox(), { type: 'ready', id: 'dev-inbox', version: '0.2.0', protocol: 1, synthetic: false, at: 't' });
    s = applyEvent(s, { type: 'source', id: 'jira', ok: false, error: 'searchJiraIssuesUsingJql: 401', items: 0, at: 't' });
    expect(s.version).toBe('0.2.0');
    expect(failingSources(s).map((f) => f.id)).toEqual(['jira']);
    s = applyEvent(s, { type: 'source', id: 'jira', ok: true, items: 3, at: 't' });
    expect(failingSources(s)).toEqual([]);
  });
});
