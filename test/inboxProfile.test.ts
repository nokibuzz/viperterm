import { describe, expect, it } from 'vitest';
import { applyProfile, diffProfile, parseProfile, profileForExport } from '../src/shared/profiles.js';

const base = { kind: 'viperterm-profile', format: 1, id: 'example-team', name: 'Example team', revision: 1, environments: { list: ['dev'], components: [], links: [] } };

describe('profile inbox defaults', () => {
  it('keeps known Dev Inbox fields and warns about the rest', () => {
    const r = parseProfile(
      JSON.stringify({
        ...base,
        inbox: {
          jira: { site: 'acme.example.atlassian.net', boards: [101, { id: 202, name: 'Kanban' }, { id: 'x' }], approvalStatuses: ['Awaiting Approval'] },
          gitlab: { url: 'https://gitlab.example.com', groups: ['acme/payments'] },
          microsoft: { tenant: 'example.com', clientId: '00000000-0000-0000-0000-000000000000', mail: false },
          slack: {},
        },
      }),
    );
    expect(r.errors).toEqual([]);
    expect(r.profile?.inbox).toEqual({
      jira: { site: 'acme.example.atlassian.net', boards: [{ id: 101 }, { id: 202, name: 'Kanban' }], approvalStatuses: ['Awaiting Approval'] },
      gitlab: { url: 'https://gitlab.example.com', groups: ['acme/payments'] },
      microsoft: { tenant: 'example.com', clientId: '00000000-0000-0000-0000-000000000000', mail: false },
    });
    expect(r.warnings.join(' ')).toMatch(/inbox\.slack/);
    expect(r.warnings.join(' ')).toMatch(/boards\[2\]/);
  });

  it('refuses tokens in the inbox section and wrong types', () => {
    expect(parseProfile(JSON.stringify({ ...base, inbox: { gitlab: { url: 'https://gitlab.example.com', token: 'x' } } })).errors[0]).toMatch(/inbox\.gitlab\.token.*never go in a profile/);
    expect(parseProfile(JSON.stringify({ ...base, inbox: [] })).errors[0]).toMatch(/"inbox" must be an object/);
    expect(parseProfile(JSON.stringify({ ...base, inbox: { gitlab: { groups: 'acme' } } })).errors[0]).toMatch(/inbox\.gitlab\.groups/);
  });

  it('omits Inbox from imports and exports when disabled and keeps saved defaults', () => {
    const text = JSON.stringify({ ...base, inbox: { jira: { boards: [101] } } });
    const active = applyProfile([], parseProfile(text).profile!)[0];
    const exported = profileForExport(active, false);
    expect(exported).toEqual(parseProfile(text, { includeInbox: false }).profile);
    expect(exported).not.toHaveProperty('inbox');
    expect(profileForExport(active, true)).toEqual(parseProfile(text).profile);
  });

  it('shows a changed inbox section in the import diff', () => {
    const a = parseProfile(JSON.stringify(base)).profile!;
    const b = parseProfile(JSON.stringify({ ...base, inbox: { jira: { boards: [101] } } })).profile!;
    const d = diffProfile(a, b);
    expect(d.same).toBe(false);
    expect(d.details).toContain('Dev Inbox defaults added: Jira');
    expect(diffProfile(b, b).same).toBe(true);
  });
});

describe('older Dev Inbox hint', async () => {
  const { olderThan, checkoutDir } = await import('../src/shared/links.js');
  it('compares versions and finds the checkout', () => {
    expect(olderThan('0.2.0', 'v0.3.0')).toBe(true);
    expect(olderThan('0.3.0', 'v0.3.0')).toBe(false);
    expect(olderThan('0.10.0', 'v0.3.0')).toBe(false);
    expect(olderThan(undefined, 'v0.3.0')).toBe(false);
    expect(checkoutDir('node ~/.local/share/viperterm/dev-inbox/dist/cli.js')).toBe('~/.local/share/viperterm/dev-inbox');
    expect(checkoutDir('dev-inbox')).toBe('~/dev-inbox');
  });
});
