import { describe, expect, it } from 'vitest';
import { linkResult, linksFor, logsqlValue, missingLinks, normalizeEnvs, vmuiUrl } from '../src/shared/envs.js';
import { hostMatches } from '../src/shared/links.js';
import { diffProfile, jiraList, parseProfile } from '../src/shared/profiles.js';
import { ssoBlock, ssoReport } from '../src/shared/sso.js';
import { normalizeBrowser, normalizeFocus } from '../src/main/settings.js';
import { clock, nextPhase, pauseRun, remaining, resumeRun, startRun } from '../src/renderer/focus.js';
import { applyEvent, emptyInbox, taskIdOf } from '../src/renderer/inbox.js';

// SYNTHETIC data only: acme hosts, generic component names.
const envs = normalizeEnvs({
  list: [
    { name: 'staging', vars: { logsEnv: 'staging.eu1' } },
    { name: 'prod', vars: { logsEnv: 'prod.eu1' } },
    { name: 'sandbox' }, // no logsEnv on purpose
  ],
  components: [
    { name: 'payments-api', vars: { logsService: 'payments-api' } },
    { name: 'web-app', vars: { logsService: 'web "app"' } },
    { name: 'batch-job' }, // no logsService on purpose
  ],
  links: [
    { name: 'Logs', type: 'victorialogs', url: 'https://logs.acme.example/select/vmui/', query: 'team:="acme" service_name:="{logsService}" environment:="{logsEnv}"', range: '5m' },
    { name: 'Argo CD', url: 'https://argocd.acme.example/applications/{component}-{env}' },
  ],
} as never);

describe('VictoriaLogs links (Envs → environment → component)', () => {
  it('builds the vmui URL with the LogsQL query for exactly that pair, last 5 minutes', () => {
    const [logs] = linksFor(envs, 'staging', 'payments-api');
    expect(logs.name).toBe('Logs');
    const u = new URL(logs.url);
    expect(u.origin + u.pathname).toBe('https://logs.acme.example/select/vmui/');
    const params = new URLSearchParams(u.hash.replace(/^#\/\?/, ''));
    expect(params.get('query')).toBe('team:="acme" service_name:="payments-api" environment:="staging.eu1"');
    expect(params.get('g0.range_input')).toBe('5m');
    expect(params.get('g0.relative_time')).toBe('last_5_minutes');
  });

  it('quotes values safely inside LogsQL', () => {
    expect(logsqlValue('web "app"\\x\n')).toBe('web \\"app\\"\\\\x ');
    const [logs] = linksFor(envs, 'prod', 'web-app');
    const q = new URLSearchParams(new URL(logs.url).hash.replace(/^#\/\?/, '')).get('query');
    expect(q).toBe('team:="acme" service_name:="web \\"app\\"" environment:="prod.eu1"');
  });

  it('names the missing value instead of building a query that covers other components or environments', () => {
    expect(linksFor(envs, 'staging', 'batch-job').map((l) => l.name)).toEqual(['Argo CD']);
    expect(missingLinks(envs, 'staging', 'batch-job')).toEqual([{ name: 'Logs', missing: ['logsService'] }]);
    expect(missingLinks(envs, 'sandbox', 'payments-api')).toEqual([{ name: 'Logs', missing: ['logsEnv'] }]);
    expect(missingLinks(envs, 'sandbox', 'batch-job')).toEqual([{ name: 'Logs', missing: ['logsService', 'logsEnv'] }]);
    expect(missingLinks(envs, 'staging', 'payments-api')).toEqual([]);
    // No component picked yet: nothing is "missing".
    expect(missingLinks(envs, 'staging')).toEqual([]);
  });

  it('accepts a base URL with or without /select/vmui and other ranges', () => {
    expect(vmuiUrl('https://logs.acme.example', 'x', '1h')).toBe('https://logs.acme.example/select/vmui/?#/?query=x&g0.range_input=1h&g0.relative_time=last_1_hour');
    expect(vmuiUrl('https://logs.acme.example/select/logsql/query', 'x')).toContain('https://logs.acme.example/select/vmui/?#/?query=x');
    expect(vmuiUrl('https://logs.acme.example/select/vmui/#/old', 'x', '45m')).toBe('https://logs.acme.example/select/vmui/?#/?query=x&g0.range_input=45m');
  });

  it('a whole matrix: every allowed pair either opens or names what is missing', () => {
    for (const e of envs.list)
      for (const c of envs.components) {
        const r = linkResult(envs.links[0], e, c)!;
        if (r.url) expect(r.missing).toEqual([]);
        else expect(r.missing.length).toBeGreaterThan(0);
      }
  });
});

describe('team profile: VictoriaLogs links, several Jira and Argo CD, browser hosts', () => {
  const base = { kind: 'viperterm-profile', format: 1, id: 'acme', name: 'Acme', revision: 3, environments: envs };
  it('keeps the VictoriaLogs link fields', () => {
    const p = parseProfile(JSON.stringify(base));
    expect(p.errors).toEqual([]);
    expect(p.profile!.environments.links[0]).toMatchObject({ type: 'victorialogs', range: '5m', query: expect.stringContaining('{logsService}') });
  });

  it('reads Jira as a list with names, Argo CD instances, VictoriaLogs and hosts that open outside', () => {
    const p = parseProfile(
      JSON.stringify({
        ...base,
        inbox: {
          jira: [
            { label: 'Sprint', site: 'acme.atlassian.net', boards: [{ id: 12, name: 'Spring board' }] },
            { label: 'Incidents', site: 'acme.atlassian.net', boards: [{ id: 34, name: 'Incident Management' }] },
          ],
          argocd: [{ label: 'Test', url: 'https://argocd-test.acme.example' }, { label: 'Prod', url: 'https://argocd.acme.example', search: 'payments' }, { label: 'broken' }],
          victorialogs: { url: 'https://logs.acme.example', serviceField: 'service_name' },
        },
        browser: { external: ['https://GitLab.acme.example/group', '*.sso.acme.example', 'not a host'] },
      }),
    );
    expect(p.errors).toEqual([]);
    const inbox = p.profile!.inbox!;
    expect(jiraList(inbox).map((j) => j.label)).toEqual(['Sprint', 'Incidents']);
    expect(jiraList(inbox)[1].boards).toEqual([{ id: 34, name: 'Incident Management' }]);
    expect(inbox.argocd).toEqual([{ label: 'Test', url: 'https://argocd-test.acme.example' }, { label: 'Prod', url: 'https://argocd.acme.example', search: 'payments' }]);
    expect(inbox.victorialogs).toEqual({ url: 'https://logs.acme.example', serviceField: 'service_name' });
    expect(p.profile!.browser).toEqual({ external: ['gitlab.acme.example', '*.sso.acme.example'] });
    expect(p.warnings.join(' ')).toMatch(/argocd\[2\].*needs "url"/);
    expect(p.warnings.join(' ')).toMatch(/not a host/);
  });

  it('still refuses tokens in a profile', () => {
    const p = parseProfile(JSON.stringify({ ...base, inbox: { victorialogs: { url: 'https://logs.acme.example', token: 'x' } } }));
    expect(p.errors[0]).toMatch(/tokens and passwords never go in a profile/);
  });

  it('one Jira object still works, and the diff names Argo CD and the outside hosts', () => {
    const one = parseProfile(JSON.stringify({ ...base, inbox: { jira: { site: 'acme.atlassian.net', boards: [7] } } })).profile!;
    expect(jiraList(one.inbox)).toEqual([{ site: 'acme.atlassian.net', boards: [{ id: 7 }] }]);
    const two = parseProfile(JSON.stringify({ ...base, inbox: { jira: { site: 'acme.atlassian.net', boards: [7] }, argocd: [{ url: 'https://argocd.acme.example' }] }, browser: { external: ['gitlab.acme.example'] } })).profile!;
    const d = diffProfile(one, two);
    expect(d.details.join(' | ')).toMatch(/Argo CD/);
    expect(d.details.join(' | ')).toMatch(/Open outside the panel: gitlab.acme.example/);
  });
});

describe('company sign-in refused in the panel', () => {
  it('names Conditional Access and device rules from Microsoft Entra', () => {
    const b = ssoBlock('https://login.microsoftonline.com/common/oauth2/authorize', 'Sign in\nAADSTS53003: Access has been blocked by Conditional Access policies.');
    expect(b).toMatchObject({ provider: 'login.microsoftonline.com', code: 'AADSTS53003' });
    expect(b!.reason).toMatch(/Conditional Access/);
    expect(ssoBlock('https://login.microsoftonline.com/x', 'AADSTS53000: Device is not in required device state')!.reason).toMatch(/compliant/);
    expect(ssoBlock('https://login.microsoftonline.com/x', "You can't get there from here. This application contains sensitive information")).toBeTruthy();
  });

  it('names Google and plain "unsupported browser" pages, in English and Serbian', () => {
    expect(ssoBlock('https://accounts.google.com/signin', 'Error 403: disallowed_useragent')).toMatchObject({ code: 'disallowed_useragent' });
    expect(ssoBlock('https://sso.acme.example/adfs/ls/', 'Your browser is not supported. Use a supported browser.')).toBeTruthy();
    expect(ssoBlock('https://acme.okta.com/app', 'Pregledač nije podržan')).toBeTruthy();
  });

  it('stays quiet on normal pages, and on IdP-only phrases outside a sign-in provider', () => {
    expect(ssoBlock('https://gitlab.acme.example/group/project/-/merge_requests/1', 'Merge request !1 · Overview · Changes')).toBeUndefined();
    expect(ssoBlock('https://wiki.acme.example/device-management', 'How to keep your device managed and compliant')).toBeUndefined();
    expect(ssoBlock('not a url', 'AADSTS53003')).toBeUndefined();
  });

  it('the report for the service owner has the host, provider and code, nothing secret', () => {
    const r = ssoReport({ provider: 'login.microsoftonline.com', code: 'AADSTS53003', reason: 'blocked', requested: 'https://gitlab.acme.example/a/b/-/merge_requests/9?private_token=nope' }, { version: '0.6.0', electron: '39.0.0' });
    expect(r).toContain('gitlab.acme.example');
    expect(r).toContain('AADSTS53003');
    expect(r).not.toContain('private_token');
    expect(r).not.toMatch(/cookie:/i);
  });

  it('hosts that always open outside', () => {
    expect(hostMatches('https://gitlab.acme.example/x', ['gitlab.acme.example'])).toBe(true);
    expect(hostMatches('https://a.sso.acme.example/', ['*.sso.acme.example'])).toBe(true);
    expect(hostMatches('https://sso.acme.example/', ['*.sso.acme.example'])).toBe(true);
    expect(hostMatches('https://evilsso.acme.example.attacker.test/', ['*.sso.acme.example'])).toBe(false);
    expect(hostMatches('nope', ['gitlab.acme.example'])).toBe(false);
  });

  it('settings keep only hosts and a plain app name', () => {
    expect(normalizeBrowser({ app: 'Google Chrome', external: ['https://GitLab.acme.example/x', 'bad host!', 'gitlab.acme.example'] })).toEqual({ app: 'Google Chrome', external: ['gitlab.acme.example'], entraSso: true, integratedAuth: [] });
    expect(normalizeBrowser({ app: 'Chrome; rm -rf ~', external: 'x' as never })).toEqual({ app: '', external: [], entraSso: true, integratedAuth: [] });
    expect(normalizeBrowser({ entraSso: false, integratedAuth: ['*.Corp.acme.example', 'bad host'] })).toMatchObject({ entraSso: false, integratedAuth: ['*.corp.acme.example'] });
  });
});

describe('focus mode', () => {
  it('focus music is your own audio file: no web page, old YouTube links dropped', () => {
    expect(normalizeFocus({}).musicFile).toBe('');
    expect(normalizeFocus({ minutes: 1000, volume: -5, musicFile: 'javascript:alert(1)' })).toMatchObject({ minutes: 240, volume: 0, musicFile: '' });
    expect(normalizeFocus({ musicFile: '/Users/dev/Library/Application Support/ViperTerm/focus-music/deep focus.mp3' }).musicFile).toMatch(/deep focus\.mp3$/);
    expect(normalizeFocus({ musicFile: 'relative/song.mp3' }).musicFile).toBe('');
    expect(normalizeFocus({ musicFile: '/tmp/notes.txt' }).musicFile).toBe('');
    expect('musicUrl' in normalizeFocus({ musicUrl: 'https://www.youtube.com/watch?v=abc' } as never)).toBe(false);
  });

  it('counts down, pauses, resumes and moves to the break', () => {
    const t0 = 1_000_000;
    const r = startRun(25, t0);
    expect(clock(remaining(r, t0))).toBe('25:00');
    const p = pauseRun(r, t0 + 60_000);
    expect(clock(remaining(p, t0 + 10 * 60_000))).toBe('24:00');
    const back = resumeRun(p, t0 + 10 * 60_000);
    expect(clock(remaining(back, t0 + 10 * 60_000))).toBe('24:00');
    expect(remaining(back, t0 + 99 * 60_000)).toBe(0);
    expect(nextPhase(back, 10, t0)).toMatchObject({ phase: 'break', done: 1 });
    expect(nextPhase(back, 0, t0)).toBeUndefined();
    expect(clock(90 * 60_000)).toBe('1:30:00');
  });
});

describe('Dev Inbox 0.4 events in ViperTerm', () => {
  it('keeps configured, kind and task, and finds the task id', () => {
    let s = applyEvent(emptyInbox(), { type: 'ready', id: 'r', version: '0.4.0', protocol: 1, synthetic: false, configured: false, at: 'x' });
    expect(s.configured).toBe(false);
    s = applyEvent(s, { type: 'card.added', id: 'task:1a2b3c4d', bucket: 'now', rule: 'task-overdue', reason: 'Your task is overdue', title: 'Write the runbook', kind: 'task', task: { priority: 'P2', severity: 'high' }, at: 'x' });
    const card = s.cards.get('task:1a2b3c4d')!;
    expect(card.task?.priority).toBe('P2');
    expect(taskIdOf(card)).toBe('1a2b3c4d');
    expect(taskIdOf({ ...card, id: 'gitlab:mr:1', kind: 'mr', task: undefined })).toBeUndefined();
  });
});

describe('0.6.1: team findings', () => {
  it('a profile may list Jira board and dashboard links, not only ids', () => {
    const r = parseProfile(
      JSON.stringify({
        kind: 'viperterm-profile',
        format: 1,
        id: 'acme',
        name: 'Acme',
        revision: 1,
        environments: { list: [], components: [] },
        inbox: { jira: { label: 'ACME', boards: ['https://acme.example.atlassian.net/jira/software/c/projects/PAY/boards/101', { url: 'https://acme.example.atlassian.net/jira/dashboards/20077', name: 'Payments' }, { id: 7 }, 'https://acme.example.atlassian.net/wiki/x'] } },
        browser: { external: ['*.acme.example', 'acme.example.atlassian.net'] },
      }),
    );
    expect(jiraList(r.profile?.inbox)[0]?.boards).toEqual([{ url: 'https://acme.example.atlassian.net/jira/software/c/projects/PAY/boards/101' }, { url: 'https://acme.example.atlassian.net/jira/dashboards/20077', name: 'Payments' }, { id: 7 }]);
    expect(r.warnings.join(' ')).toMatch(/not a Jira board, dashboard, filter or search link/);
    // Company hosts open in your real browser, where the company sign-in works.
    expect(hostMatches('https://gitlab.acme.example/x', r.profile!.browser!.external!)).toBe(true);
    expect(hostMatches('https://acme.example.atlassian.net/browse/PAY-1', r.profile!.browser!.external!)).toBe(true);
  });

  it('Inbox cards carry their category (your named board, or "Jira · other")', () => {
    const s = applyEvent(emptyInbox(), { type: 'card.added', id: 'c1', bucket: 'today', rule: 'assigned', reason: 'Assigned to you', title: 'PAY-1', category: 'Sprint board', at: 'x' });
    expect(s.cards.get('c1')?.category).toBe('Sprint board');
  });
});
