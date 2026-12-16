import { useState } from 'react';
import { bookmarkGroups, DEV_INBOX_INSTALL, type Bookmark, type BookmarkSettings } from '../shared/links.js';
import { LinkActions } from './SidePanel.js';
import type { InboxStatus } from '../shared/types.js';
import { api } from './api.js';

/** Links panel: your quick links, then the built-in AI tools and learning lists (can be hidden). */
export function LinksView({ bookmarks, team, teamName, open, currentPage }: { bookmarks: BookmarkSettings; team?: Bookmark[]; teamName?: string; open: (url: string, external: boolean) => void; currentPage?: { url: string; title: string } }) {
  const groups = [...(team?.length ? [{ id: 'team' as const, title: `Team · ${teamName ?? 'profile'}`, items: team }] : []), ...bookmarkGroups(bookmarks)];
  const save = (b: BookmarkSettings) => void api.saveSettings({ bookmarks: b });
  const addCurrent = () => {
    if (!currentPage?.url || bookmarks.links.some((l) => l.url === currentPage.url)) return;
    save({ ...bookmarks, links: [...bookmarks.links, { name: currentPage.title || currentPage.url, url: currentPage.url }] });
  };
  const remove = (url: string) => save({ ...bookmarks, links: bookmarks.links.filter((l) => l.url !== url) });
  return (
    <div className="links-view" data-links>
      <div className="inbox-actions">
        <button onClick={addCurrent} disabled={!currentPage?.url} title={currentPage?.url ? `Add ${currentPage.url}` : 'Open a page in the browser panel first'}>
          + Add the browser page
        </button>
        <button onClick={() => save({ ...bookmarks, builtIn: !bookmarks.builtIn })}>{bookmarks.builtIn ? 'Hide learning lists' : 'Show learning lists'}</button>
      </div>
      {groups.map((g) => (
        <section key={g.id} className="links-group" data-links-group={g.id}>
          <h4>{g.title}</h4>
          {g.items.length === 0 && g.id === 'mine' && (
            <p className="muted small">Add the browser page with the button above, or list links in settings under "bookmarks" → "links".</p>
          )}
          {g.items.map((b: Bookmark) => (
            <div key={b.url} className="item-row link" onClick={(e) => open(b.url, e.shiftKey)} title={`${b.url}\nShift+click: default browser`}>
              <span className="row-main">
                <span className="row-title">{b.name}</span>
                <span className="row-sub">{b.note ?? b.url.replace(/^https?:\/\//, '')}</span>
              </span>
              <LinkActions url={b.url} onPanel={() => open(b.url, false)} onExternal={() => open(b.url, true)} />
              {g.id === 'mine' && (
                <button
                  className="icon remove"
                  title="Remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(b.url);
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export interface GuideState {
  integration: boolean;
  shell: string;
  agents: string[];
  inbox: InboxStatus;
  inboxCommand?: string;
  skillPacks: string[];
  skillsMissing?: string[];
  envLinks: number;
  bookmarks: BookmarkSettings;
  browserEnv: boolean;
}

type Step = { id: string; title: string; state: 'ok' | 'todo' | 'info'; text: string; action?: { label: string; run: () => void } };

/** Guide: what ViperTerm needs to work fully, checked live where it can be. */
export function GuideView({ g, runInTab, insertEnvExample, installSkills, openView }: { g: GuideState; runInTab: (cmd: string) => void; insertEnvExample: () => void; installSkills: () => void; openView: (v: 'links' | 'envs' | 'inbox') => void }) {
  const [copied, setCopied] = useState<string>();
  const copy = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(id);
  };
  const inboxOk = g.inbox.state === 'running';
  const steps: Step[] = [
    {
      id: 'shell',
      title: 'Shell integration',
      state: g.integration ? 'ok' : 'todo',
      text: g.integration
        ? `Active in ${g.shell.split('/').pop()}: command marks, exit codes, folder, tab names.`
        : `Not active in this tab. It works with zsh and bash; check "shell" and "shellIntegration" in settings.`,
      action: g.integration ? undefined : { label: 'Open settings', run: () => api.openSettingsFile() },
    },
    {
      id: 'agents',
      title: 'Coding agents',
      state: g.agents.length ? 'ok' : 'todo',
      text: g.agents.length
        ? `Found: ${g.agents.join(', ')}. Start one with ⇧⌘N or the ✦ agent button.`
        : 'No agent on your PATH. Install Claude Code (npm i -g @anthropic-ai/claude-code) or Codex (npm i -g @openai/codex).',
    },
    {
      id: 'notify',
      title: 'Agent notifications',
      state: 'info',
      text: 'A red "needs you" tab when an agent asks for permission. Claude Code: /config → Notifications → terminal bell. Codex: add "notifications = true" under [tui] in ~/.codex/config.toml (if [tui] is there, add only that line), then restart the Codex tab. Dev Inbox hooks (Setup wizard) are a separate step: they write ~/.codex/hooks.json; approve them once with /hooks in Codex.',
      action: { label: copied === 'notify' ? 'Copied' : 'Copy Codex lines', run: () => copy('notify', '[tui]\nnotifications = true') },
    },
    {
      id: 'inbox',
      title: 'Dev Inbox',
      state: inboxOk ? 'ok' : 'todo',
      text: inboxOk
        ? `Running${g.inbox.state === 'running' && g.inbox.version ? ` (dev-inbox ${g.inbox.version})` : ''}. Setup connects GitLab or Jira; until then it shows synthetic data. Doctor tests each source with a real query.`
        : g.inbox.state === 'off'
          ? 'Turned off in settings.'
          : g.inbox.state === 'incompatible'
            ? `Too old for ViperTerm: ${g.inbox.detail}`
            : g.inbox.state === 'starting'
              ? 'Starting…'
              : g.inbox.state === 'error'
                ? `Stopped: ${g.inbox.detail}`
                : `Not found. Open the Inbox panel and click "Find Dev Inbox", or install it once: ${DEV_INBOX_INSTALL.replace('\n', ' && ')}`,
      action: inboxOk ? { label: 'Setup wizard', run: () => runInTab(`${g.inboxCommand ?? 'dev-inbox'} wizard`) } : { label: 'Open Inbox panel', run: () => openView('inbox') },
    },
    {
      id: 'skills',
      title: 'Agent skills (Speedx)',
      state: !g.skillPacks.length ? 'info' : g.skillsMissing && g.skillsMissing.length === 0 ? 'ok' : 'todo',
      text: !g.skillPacks.length
        ? 'No skill packs in settings ("skillPacks").'
        : g.skillsMissing?.length
          ? `Not installed: ${g.skillsMissing.join(', ')}. Installs for Claude Code, Codex and Cursor in a tab you can see.`
          : `Installed: ${g.skillPacks.join(', ')}. Update any time with vt skills.`,
      action: g.skillPacks.length ? { label: g.skillsMissing?.length ? 'Install' : 'Update', run: installSkills } : undefined,
    },
    {
      id: 'envs',
      title: 'Environment links',
      state: g.envLinks ? 'ok' : 'todo',
      text: g.envLinks ? `${g.envLinks} URL templates. Open them with ⌘E or vt env <env> <component>.` : 'Describe your Argo CD, logs and app URLs once; then open them per environment and component without a token.',
      action: g.envLinks ? { label: 'Open Envs', run: () => openView('envs') } : { label: 'Insert an example', run: insertEnvExample },
    },
    {
      id: 'links',
      title: 'Quick links and learning',
      state: 'ok',
      text: `${g.bookmarks.links.length} quick links. AI docs and agentic-development material: ${g.bookmarks.builtIn ? 'shown' : 'hidden'} (⇧⌘L).`,
      action: { label: 'Open Links', run: () => openView('links') },
    },
    {
      id: 'browser',
      title: 'Links stay in ViperTerm',
      state: g.browserEnv ? 'ok' : 'info',
      text: g.browserEnv
        ? '⌘+click, vt open and tools that use $BROWSER (gh, Vite, Python) open pages in the browser panel. Sign in there once per site.'
        : '"browserEnv" is off: tools open your default browser.',
    },
    {
      id: 'update',
      title: 'Updates',
      state: 'info',
      text: 'Quit ViperTerm (⌘Q), then run the install command again in another terminal.',
      action: { label: copied === 'update' ? 'Copied' : 'Copy command', run: () => copy('update', 'curl -fsSL https://raw.githubusercontent.com/nokibuzz/viperterm/main/install.sh | bash') },
    },
  ];
  const done = steps.filter((s) => s.state === 'ok').length;
  const todo = steps.filter((s) => s.state === 'todo').length;
  return (
    <div className="guide" data-guide>
      <p className="muted small">
        {done} ready{todo ? ` · ${todo} to do` : ''}. Checks update live. Keys: ⇧⌘P palette · ⌘J next tab that needs you · ⌘R history.
      </p>
      {steps.map((s) => (
        <div key={s.id} className={`guide-step ${s.state}`} data-guide-step={s.id} data-state={s.state}>
          <span className="guide-mark">{s.state === 'ok' ? '✓' : s.state === 'todo' ? '○' : 'i'}</span>
          <div className="guide-body">
            <div className="guide-title">{s.title}</div>
            <div className="small">{s.text}</div>
            {s.action && (
              <button className="guide-action" onClick={s.action.run}>
                {s.action.label}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
