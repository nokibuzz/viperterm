import { describe, expect, it } from 'vitest';
import { parseEvent } from '../src/main/inbox.js';
import { dropText, pathsFromUriList, shellEscape } from '../src/shared/drop.js';
import { devInboxUpdate } from '../src/shared/links.js';
import { applyProfile, diffProfile, effectiveEnvs, parseProfile, revertProfile } from '../src/shared/profiles.js';
import { normalizeEnvs } from '../src/shared/envs.js';

const base = {
  kind: 'viperterm-profile',
  format: 1,
  id: 'payments',
  name: 'Payments team',
  revision: 1,
  environments: { list: ['dev', 'prod'], components: [{ name: 'web-app', envs: ['dev'] }], links: [{ name: 'App', url: 'https://{component}.{env}.example.com' }] },
  folders: ['payments-'],
};
const parse = (o: unknown) => parseProfile(JSON.stringify(o));

describe('Dev Inbox events: only known types with their fields', () => {
  it('ignores an unknown type and events without required fields', () => {
    expect(parseEvent('{"type":"hello","id":"x"}')).toBeUndefined();
    expect(parseEvent('{"type":"ready","id":"dev-inbox"}')).toBeUndefined();
    expect(parseEvent('{"type":"card.added","id":"c1","bucket":"later","title":"t"}')).toBeUndefined();
    expect(parseEvent('{"type":"source","id":"jira"}')).toBeUndefined();
    expect(parseEvent('starting dev-inbox…')).toBeUndefined();
  });
  it('accepts a valid ready, card and source event', () => {
    expect(parseEvent('{"type":"ready","id":"dev-inbox","version":"0.2.0","protocol":1,"synthetic":true,"at":"t"}')?.type).toBe('ready');
    expect(parseEvent('{"type":"card.added","id":"c1","bucket":"now","title":"Review MR","rule":"r","reason":"x","at":"t"}')?.type).toBe('card.added');
    expect(parseEvent('{"type":"source","id":"jira","ok":false,"error":"401","items":0,"at":"t"}')?.type).toBe('source');
  });
});

describe('updating an existing Dev Inbox checkout', () => {
  it('moves main or an older tag to the tested tag, no git pull on a detached tag', () => {
    const cmd = devInboxUpdate('~/dev-inbox');
    expect(cmd).toBe('cd ~/dev-inbox && git fetch --tags origin && git checkout v0.3.0 && npm ci && npm run build');
    expect(cmd).not.toContain('git pull');
  });
});

describe('team profile review fixes', () => {
  it('shows a change of folder rules, and of the name', () => {
    const before = applyProfile([], parse(base).profile!, 't1')[0];
    const d = diffProfile(before, parse({ ...base, revision: 2, name: 'Payments', folders: ['payments-', 'billing'] }).profile!);
    expect(d.same).toBe(false);
    expect(d.folders.added).toEqual(['billing']);
    expect(d.details).toEqual(['Name: Payments team → Payments']);
  });
  it('an identical import keeps the Revert point', () => {
    let stored = applyProfile([], parse(base).profile!, 't1');
    stored = applyProfile(stored, parse({ ...base, revision: 2, folders: ['pay-'] }).profile!, 't2');
    expect(stored[0].previous?.folders).toEqual(['payments-']);
    const again = applyProfile(stored, parse({ ...base, revision: 2, folders: ['pay-'] }).profile!, 't3');
    expect(again[0].previous?.folders).toEqual(['payments-']);
    expect(revertProfile(again, 'payments')[0].folders).toEqual(['payments-']);
  });
  it('drops deploy patterns and after-deploy actions, and says why', () => {
    const r = parse({ ...base, command: 'make deploy', environments: { ...base.environments, deployCommands: ['echo hi'], afterDeploy: 'open' } });
    expect(r.profile?.environments).not.toHaveProperty('deployCommands');
    expect(r.profile?.environments).not.toHaveProperty('afterDeploy');
    expect(r.warnings.join('\n')).toMatch(/deployCommands.*personal settings/);
    const own = normalizeEnvs({ deployCommands: ['./ship'], afterDeploy: 'off' });
    expect(effectiveEnvs(own, r.profile).deployCommands).toEqual(['./ship']);
  });
  it('names the field when a type is wrong, and never throws', () => {
    expect(parse({ ...base, environments: { ...base.environments, list: {} } }).errors).toEqual(['"environments.list" must be a list, not an object.']);
    expect(parse({ ...base, environments: { ...base.environments, components: [42] } }).errors[0]).toBe('"environments.components[0]" must be a name or an object, not a number.');
    expect(parse({ ...base, environments: { ...base.environments, links: [{ name: 'App' }] } }).errors[0]).toBe('"environments.links[0].url" must be text, not null.');
    expect(parse({ ...base, environments: [] }).errors[0]).toBe('"environments" must be an object, not a list.');
    expect(parse({ ...base, folders: 'payments-' }).errors[0]).toBe('"folders" must be a list of text, not a string.');
    expect(normalizeEnvs({ list: {} as never }).list).toEqual([]);
  });
});

describe('dropping files on a terminal', () => {
  it('types escaped paths with a space after them', () => {
    expect(shellEscape('/Users/a/My Files/shot (1).png')).toBe('/Users/a/My\\ Files/shot\\ \\(1\\).png');
    expect(dropText(['/tmp/a.txt', '/tmp/retest folder'])).toBe('/tmp/a.txt /tmp/retest\\ folder ');
    expect(dropText([])).toBe('');
  });
  it('reads file URLs from a uri-list', () => {
    expect(pathsFromUriList('# comment\r\nfile:///tmp/retest%20folder\r\nhttps://example.com\r\n')).toEqual(['/tmp/retest folder']);
  });
});
