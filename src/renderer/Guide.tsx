import { useEffect, useState } from 'react';
import { bookmarkGroups, DEV_INBOX_INSTALL, type Bookmark, type BookmarkSettings } from '../shared/links.js';
import { entraLine, LinkActions } from './SidePanel.js';
import type { BrowserSettings, InboxStatus, InstalledBrowser, ShellAssist, ShellAssistInfo, SignInStatus } from '../shared/types.js';
import { IT_REQUEST } from '../shared/signin.js';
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
  inboxEnabled: boolean;
  inbox: InboxStatus;
  inboxCommand?: string;
  skillPacks: string[];
  skillsMissing?: string[];
  envLinks: number;
  bookmarks: BookmarkSettings;
  browserEnv: boolean;
  /** Synthetic demo cards are on (Guide → Show demo). */
  demo: boolean;
  /** Dev Inbox has a setup (from its "ready" line; undefined for Dev Inbox before 0.4). */
  configured?: boolean;
  /** Browser for pages whose sign-in refuses the panel; "" is the Mac's default. */
  browserApp: string;
  externalHosts: string[];
  shellAssist: ShellAssist;
}

const ASSIST_PARTS: { key: keyof ShellAssist; label: string; title: string }[] = [
  { key: 'autosuggest', label: 'Suggestions', title: 'Gray suggestion from your history as you type; → accepts (zsh)' },
  { key: 'highlight', label: 'Syntax colors', title: 'Unknown commands red, strings yellow, while you type (zsh)' },
  { key: 'autocorrect', label: 'Typo fixes', title: '"correct gti to git?", and the closest commands for an unknown one' },
  { key: 'completion', label: 'Completion', title: 'Menu completion, case-insensitive matches; Up/Down search the history for what you typed' },
  { key: 'tools', label: 'fzf, zoxide', title: 'Ctrl+R fuzzy history, Ctrl+T files, z <folder>: when you installed them' },
];

/** Turn each part of the shell assist on or off (new tabs). */
function AssistPick({ value }: { value: ShellAssist }) {
  return (
    <div className="assist-pick" data-assist-pick>
      {ASSIST_PARTS.map((p) => (
        <label key={p.key} title={p.title}>
          <input type="checkbox" checked={value[p.key]} data-assist={p.key} onChange={(e) => void api.saveSettings({ shellAssist: { ...value, [p.key]: e.target.checked } })} /> {p.label}
        </label>
      ))}
    </div>
  );
}

type Step = { id: string; title: string; state: 'ok' | 'todo' | 'info'; text: string; action?: { label: string; run: () => void }; action2?: { label: string; run: () => void }; extra?: React.ReactNode };

/** Pick the browser for "open outside": only browsers found in Applications are listed. */
export function BrowserPick({ value, onChange }: { value: string; onChange: (app: string) => void }) {
  const [found, setFound] = useState<InstalledBrowser[]>([]);
  useEffect(() => void api.browsersInstalled().then(setFound), []);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} data-browser-pick title="Where pages open outside ViperTerm">
      <option value="">Default browser of this Mac</option>
      {found.map((b) => (
        <option key={b.name} value={b.name}>
          {b.name}
        </option>
      ))}
      {value && !found.some((b) => b.name === value) && <option value={value}>{value} (not found)</option>}
    </select>
  );
}

/** Guide: what ViperTerm needs to work fully, checked live where it can be. */
export function GuideView({ g, runInTab, insertEnvExample, installSkills, openView, setup }: { g: GuideState; runInTab: (cmd: string) => void; insertEnvExample: () => void; installSkills: () => void; openView: (v: 'links' | 'envs' | 'inbox') => void; setup?: () => void }) {
  const [copied, setCopied] = useState<string>();
  const [signIn, setSignIn] = useState<SignInStatus>();
  useEffect(() => void api.browserSignIn?.().then(setSignIn), []);
  const [assist, setAssist] = useState<ShellAssistInfo>();
  useEffect(() => void api.shellAssistInfo?.().then(setAssist), []);
  const shellName = g.shell.split('/').pop() ?? 'zsh';
  const missingTools = assist ? [!assist.fzf && 'fzf', !assist.zoxide && 'zoxide'].filter(Boolean) : [];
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
      id: 'assist',
      title: 'Shell assist',
      state: g.integration && Object.values(g.shellAssist).some(Boolean) ? 'ok' : 'info',
      text:
        (shellName === 'bash'
          ? 'bash: completion without case, Up/Down search the history for what you typed, typo fixes for folders (cd), fzf and zoxide when installed. Suggestions as you type and syntax colors need zsh.'
          : 'zsh: a gray suggestion from your history as you type (→ accepts), syntax colors, "correct gti to git?", menu completion, and Up/Down search the history for what you typed. Plugins you load yourself (oh-my-zsh) are not loaded twice.') +
        (missingTools.length ? ` Optional: brew install ${missingTools.join(' ')} for Ctrl+R fuzzy history and z <folder>.` : '') +
        ' Changes apply to new tabs.',
      extra: <AssistPick value={g.shellAssist} />,
      action: missingTools.length ? { label: `Install ${missingTools.join(' + ')}`, run: () => runInTab(`brew install ${missingTools.join(' ')}`) } : undefined,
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
      text: 'A red "needs you" tab when an agent asks for permission. Claude Code: /config → Notifications → terminal bell. Codex: add "notifications = true" under [tui] in ~/.codex/config.toml (if [tui] is there, add only that line), then restart the Codex tab.' + (g.inboxEnabled ? ' Dev Inbox hooks (Setup wizard) are a separate step: they write ~/.codex/hooks.json; approve them once with /hooks in Codex.' : ''),
      action: { label: copied === 'notify' ? 'Copied' : 'Copy Codex lines', run: () => copy('notify', '[tui]\nnotifications = true') },
    },
    ...(g.inboxEnabled ? [{
      id: 'inbox',
      title: 'Dev Inbox',
      state: inboxOk && g.configured !== false ? 'ok' : 'todo',
      text: inboxOk
        ? `Running${g.inbox.state === 'running' && g.inbox.version ? ` (dev-inbox ${g.inbox.version})` : ''}. ${
            g.configured === false
              ? 'Not set up yet: Setup connects Jira, GitLab, Argo CD, your calendar and Sentry, Grafana or VictoriaLogs; the Inbox reloads by itself when it ends. Your own tasks (+ Task) work already.'
              : 'Setup adds or changes sources; Doctor tests each one with a real query.'
          }${g.demo ? ' Demo is on: the cards are SYNTHETIC.' : ' Want to see it first? Show demo fills it with SYNTHETIC cards; Turn off demo (or Setup) clears them.'}`
        : g.inbox.state === 'off'
          ? 'Turned off in settings.'
          : g.inbox.state === 'incompatible'
            ? `Too old for ViperTerm: ${g.inbox.detail}`
            : g.inbox.state === 'starting'
              ? 'Starting…'
              : g.inbox.state === 'error'
                ? `Stopped: ${g.inbox.detail}`
                : `Not found. Open the Inbox panel and click "Find Dev Inbox", or install it once: ${DEV_INBOX_INSTALL.replace('\n', ' && ')}`,
      action: inboxOk ? { label: 'Setup wizard', run: () => (setup ? setup() : runInTab(`${g.inboxCommand ?? 'dev-inbox'} wizard`)) } : { label: 'Open Inbox panel', run: () => openView('inbox') },
      action2: inboxOk ? { label: g.demo ? 'Turn off demo' : 'Show demo', run: () => void api.saveSettings({ devInbox: { enabled: true, demo: !g.demo } }) } : undefined,
    } satisfies Step] : []),
    {
      id: 'signin',
      title: 'Company sign-in',
      state: signIn?.entra.available ? 'ok' : 'info',
      text: `The panel signs in like a company browser where the company allows it: Microsoft with this Mac's sign-in (Company Portal or Platform SSO), Kerberos for ${signIn?.integratedAuth.length ? signIn.integratedAuth.join(', ') : 'the hosts in your company browser policy (none found)'}, and certificates${signIn?.certRules ? ` (${signIn.certRules} company rules)` : ''}. Microsoft sign-in: ${signIn ? entraLine(signIn) : '…'}. When a sign-in is still refused, the panel says so and opens the page in the browser below. ${g.externalHosts.length ? `Always outside: ${g.externalHosts.join(', ')}.` : ''}`,
      extra: <BrowserPick value={g.browserApp} onChange={(app) => void api.saveSettings({ browser: { app } as BrowserSettings })} />,
      action: signIn && !signIn.entra.available && signIn.entra.module === 'ok' ? { label: copied === 'it' ? 'Copied' : 'Copy the request for IT', run: () => copy('it', IT_REQUEST) } : undefined,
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
      title: g.browserEnv ? 'Links stay in ViperTerm' : 'Links open in your browser',
      state: g.browserEnv ? 'ok' : 'info',
      text: g.browserEnv
        ? '⌘+click, vt open and tools that use $BROWSER (gh, Vite, Python) open pages in the browser panel. Sign in there once per site.'
        : '⌘+click and tools such as gh or Vite open your default browser. ⇧⌘+click uses the browser panel; the palette (Links open in) switches the two.',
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
        {done} ready{todo ? ` · ${todo} to do` : ''}. Checks update live. Keys: ⇧⌘P palette · ⌘P go to anything · ⌘J next tab that needs you · ⌥⌘[ back · ⌘R history.
      </p>
      {steps.map((s) => (
        <div key={s.id} className={`guide-step ${s.state}`} data-guide-step={s.id} data-state={s.state}>
          <span className="guide-mark">{s.state === 'ok' ? '✓' : s.state === 'todo' ? '○' : 'i'}</span>
          <div className="guide-body">
            <div className="guide-title">{s.title}</div>
            <div className="small">{s.text}</div>
            {s.extra && <div className="guide-extra">{s.extra}</div>}
            {s.action && (
              <button className="guide-action" onClick={s.action.run}>
                {s.action.label}
              </button>
            )}
            {s.action2 && (
              <button className="guide-action" onClick={s.action2.run} data-guide-action2={s.id}>
                {s.action2.label}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
