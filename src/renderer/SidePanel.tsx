import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { componentsFor, linksFor, missingLinks, type EnvSettings, type ResolvedLink } from '../shared/envs.js';
import { applyProfile, diffProfile, exportProfile, jiraList, parseProfile, profileForExport, revertProfile, slug, type ParsedProfile, type StoredProfile } from '../shared/profiles.js';
import { checkoutDir, DEV_INBOX_INSTALL, DEV_INBOX_REF, devInboxUpdate, olderThan } from '../shared/links.js';
import { normalizeUrl } from '../shared/osc.js';
import { ssoReport } from '../shared/sso.js';
import { IT_REQUEST, isEntraHost } from '../shared/signin.js';
import type { BrowserSettings, BrowserState, InboxCandidate, InboxStatus, Settings, SignInStatus, TaskInput, TaskRecord } from '../shared/types.js';
import { api } from './api.js';
import { BrowserPick, GuideView, LinksView, type GuideState } from './Guide.js';
import { failingSources, taskIdOf, type InboxCard, type InboxSession, type InboxState } from './inbox.js';
import type { BookmarkSettings } from '../shared/links.js';

export type SideView = 'inbox' | 'browser' | 'activity' | 'envs' | 'links' | 'guide';

export interface ActivityEntry {
  key: string;
  paneId: string;
  text?: string;
  cwd?: string;
  start: number;
  end: number;
  exit?: number;
}

export function SidePanel(props: {
  view: SideView;
  setView: (v: SideView) => void;
  width: number;
  setWidth: (w: number) => void;
  onClose: () => void;
  inbox: InboxState;
  status: InboxStatus;
  inboxCommand?: string;
  runInTab: (command: string) => void;
  openCard: (c: InboxCard) => void;
  focusSession: (s: InboxSession) => string | undefined;
  browser: BrowserState;
  browserCovered: boolean;
  activity: ActivityEntry[];
  showCommand: (e: ActivityEntry) => void;
  envs: EnvSettings;
  guessComponent?: string;
  openEnvLink: (l: ResolvedLink, where?: 'panel' | 'external') => void;
  insertEnvExample: () => void;
  settings: Settings;
  activeProfile?: StoredProfile;
  teamLinks: { name: string; url: string; note?: string }[];
  teamName?: string;
  bookmarks: BookmarkSettings;
  openLink: (url: string, external: boolean) => void;
  guide: GuideState;
  installSkills: () => void;
}) {
  const onDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const move = (ev: PointerEvent) => props.setWidth(Math.min(Math.max(280, window.innerWidth - ev.clientX), window.innerWidth - 320));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging');
    };
    document.body.classList.add('dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <aside className="side" style={{ width: props.width }}>
      <div className="side-drag" onPointerDown={onDrag} />
      <div className="side-tabs">
        {props.settings.devInbox.enabled && (
          <button className={props.view === 'inbox' ? 'on' : ''} onClick={() => props.setView('inbox')}>
            Inbox
          </button>
        )}
        <button className={props.view === 'browser' ? 'on' : ''} onClick={() => props.setView('browser')}>
          Browser
        </button>
        <button className={props.view === 'activity' ? 'on' : ''} onClick={() => props.setView('activity')}>
          Activity
        </button>
        <button className={props.view === 'envs' ? 'on' : ''} onClick={() => props.setView('envs')}>
          Envs
        </button>
        <button className={props.view === 'links' ? 'on' : ''} onClick={() => props.setView('links')} title="Quick links and learning (⇧⌘L)">
          Links
        </button>
        <button className={props.view === 'guide' ? 'on' : ''} onClick={() => props.setView('guide')} title="What ViperTerm needs (⇧⌘G)">
          Guide
        </button>
        <span className="spacer" />
        <button className="icon" onClick={props.onClose} title="Close panel">
          ✕
        </button>
      </div>
      {props.view === 'inbox' && <InboxView {...props} />}
      {props.view === 'browser' && <BrowserView inboxEnabled={props.settings.devInbox.enabled} state={props.browser} covered={props.browserCovered} width={props.width} browser={props.settings.browser} />}
      {props.view === 'activity' && <ActivityView list={props.activity} show={props.showCommand} />}
      {props.view === 'links' && <LinksView bookmarks={props.bookmarks} team={props.teamLinks} teamName={props.teamName} open={props.openLink} currentPage={props.browser.url ? { url: props.browser.url, title: props.browser.title } : undefined} />}
      {props.view === 'guide' && <GuideView g={props.guide} runInTab={props.runInTab} insertEnvExample={props.insertEnvExample} installSkills={props.installSkills} openView={props.setView} setup={() => void wizardCommand(props.inboxCommand ?? 'dev-inbox', props.activeProfile).then(props.runInTab)} />}
      {props.view === 'envs' && <EnvsView envs={props.envs} guess={props.guessComponent} open={props.openEnvLink} insertExample={props.insertEnvExample} settings={props.settings} active={props.activeProfile} />}
    </aside>
  );
}

/** "Jira (2 boards), GitLab (1 group), Teams/Outlook" for the profile preview. */
export function inboxSummary(i: NonNullable<StoredProfile['inbox']>): string {
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
  const jiras = jiraList(i);
  const boards = jiras.reduce((sum, j) => sum + (j.boards?.length ?? 0), 0);
  return [
    jiras.length > 0 && `Jira${jiras.length > 1 ? ` ×${jiras.length}` : ''}${boards ? ` (${n(boards, 'board')})` : ''}`,
    i.gitlab && `GitLab${i.gitlab.groups?.length ? ` (${n(i.gitlab.groups.length, 'group')})` : ''}`,
    i.argocd?.length && `Argo CD (${n(i.argocd.length, 'instance')})`,
    i.victorialogs && 'VictoriaLogs',
    i.microsoft && 'Teams/Outlook',
  ]
    .filter(Boolean)
    .join(', ');
}

/** `dev-inbox wizard`, with the active team profile's defaults (hosts, boards, groups) when it has some. */
export async function wizardCommand(cmd: string, profile?: StoredProfile): Promise<string> {
  if (!profile?.inbox) return `${cmd} wizard`;
  const file = await api.profileInboxFile({ id: profile.id, name: profile.name, inbox: profile.inbox });
  return `${cmd} wizard --profile '${file.replace(/'/g, `'\\''`)}'`;
}

function InboxView({ inbox, status, inboxCommand, runInTab, openCard, focusSession, activeProfile, settings }: Parameters<typeof SidePanel>[0]) {
  const [miss, setMiss] = useState<string>();
  /** The task form: a new task, or the id of the one being edited. */
  const [form, setForm] = useState<{ id?: string; task?: TaskRecord }>();
  const demo = !!settings.devInbox.demo;
  const setDemo = (on: boolean) => void api.saveSettings({ devInbox: { ...settings.devInbox, demo: on } });
  const taskOp = async (op: 'done' | 'rm', id: string) => {
    const r = await api.inboxTask(op, id);
    if (!r.ok) setMiss(`Task: ${r.error ?? 'not saved'}`);
  };
  const editTask = async (id: string) => {
    const r = await api.inboxTask('show', id);
    if (r.ok && r.task) setForm({ id, task: r.task });
    else setMiss(`Task: ${r.error ?? 'not found'}`);
  };
  const tasksOk = !olderThan(status.state === 'running' ? status.version : undefined, '0.4.0');
  const cards = [...inbox.cards.values()].sort((a, b) => b.at.localeCompare(a.at));
  const sessions = [...inbox.sessions.values()].sort((a, b) => b.at.localeCompare(a.at));
  const group = (bucket: InboxCard['bucket']) => cards.filter((c) => c.bucket === bucket);
  const cmd = inboxCommand ?? 'dev-inbox';
  const actions = (
    <div className="inbox-actions">
      <button onClick={() => setForm(form ? undefined : {})} disabled={!tasksOk} data-task-new title={tasksOk ? 'Add your own task: priority, severity, due date, goal, link' : 'Tasks need Dev Inbox 0.4 or newer'}>
        + Task
      </button>
      <button onClick={() => runInTab(cmd)} title="The full Dev Inbox in a new tab">Full inbox</button>
      <button onClick={() => void wizardCommand(cmd, activeProfile).then(runInTab)} data-inbox-setup title={activeProfile?.inbox ? `Connect Jira, GitLab, Teams and Outlook with the defaults of ${activeProfile.name} (you type only your tokens)` : 'Connect Jira, GitLab, Teams, Outlook and more'}>
        Setup
      </button>
      <button onClick={() => runInTab(`${cmd} doctor`)} title="What works and what to fix">Doctor</button>
      <button onClick={() => runInTab(`${cmd} doctor --copy`)} title="Doctor report without hosts, e-mails, tokens or your home path, copied for a bug report">Copy report</button>
      <button onClick={() => api.inboxRestart()} title="Restart the event stream">↻</button>
    </div>
  );
  if (status.state === 'missing') return <InboxSetup detail={status.detail} runInTab={runInTab} />;
  if (status.state === 'incompatible') return <InboxSetup detail={`${status.command}: ${status.detail}`} incompatible path={status.path} runInTab={runInTab} />;
  const failing = failingSources(inbox);
  return (
    <div className="inbox">
      {actions}
      {status.state === 'error' && (
        <div className="notice bad">
          Dev Inbox stopped: {status.detail}. Retrying. <a onClick={() => runInTab(`${cmd} doctor`)}>Run doctor</a>
        </div>
      )}
      {status.state === 'starting' && <div className="notice">Connecting to Dev Inbox…</div>}
      {failing.map((f) => (
        <div key={f.id} className="notice bad" data-source-failing={f.id}>
          {f.id}: cards are not loading{f.stale ? ' (showing older ones)' : ''}. {f.error} <a onClick={() => runInTab(`${cmd} doctor`)}>Run doctor</a>
        </div>
      ))}
      {form && (
        <TaskForm
          initial={form.task}
          onCancel={() => setForm(undefined)}
          onSave={async (input) => {
            const r = await api.inboxTask(form.id ? 'edit' : 'add', form.id, input);
            if (!r.ok) return r.error ?? 'Not saved';
            setForm(undefined);
            setMiss(undefined);
            return undefined;
          }}
        />
      )}
      {(cards.some((c) => c.synthetic) || (demo && inbox.synthetic)) && (
        <div className="notice synthetic" data-inbox-demo>
          SYNTHETIC DATA: this is the demo, not your work. <a onClick={() => setDemo(false)}>Turn off demo</a> · <a onClick={() => void wizardCommand(cmd, activeProfile).then(runInTab)}>Set up Dev Inbox</a>
        </div>
      )}
      {status.state === 'running' && inbox.configured === false && !inbox.synthetic && (
        <div className="notice" data-inbox-unconfigured>
          <b>Dev Inbox is not set up yet.</b> Setup connects Jira, GitLab, Argo CD, your calendar and Sentry, Grafana or VictoriaLogs{activeProfile?.inbox ? ` with the defaults of ${activeProfile.name}` : ''}. The Inbox reloads by itself when it ends. Your own tasks work already.
          <div className="inline-form">
            <button onClick={() => void wizardCommand(cmd, activeProfile).then(runInTab)}>Set up</button>
            <button onClick={() => setDemo(true)} title="SYNTHETIC cards, to see how it works; turn it off any time">Show demo</button>
          </div>
        </div>
      )}
      {status.state === 'running' && olderThan(status.version, DEV_INBOX_REF) && (
        <div className="notice" data-inbox-older>
          Dev Inbox {status.version} works. {DEV_INBOX_REF} adds a setup menu (change one part at a time), Jira board and dashboard links, a category on every card, and alerts to your private Teams chat.{' '}
          <a onClick={() => runInTab(devInboxUpdate(checkoutDir(cmd)))} title={devInboxUpdate(checkoutDir(cmd))}>Update in a tab</a>
        </div>
      )}
      {miss && <div className="notice">{miss}</div>}
      <Section title="Agents and jobs" count={sessions.length} open>
        {sessions.length === 0 && <div className="muted small">No agent or long command running.</div>}
        {sessions.map((s) => (
          <div
            key={s.id}
            className={`item-row session ${s.state}`}
            onClick={() => {
              const why = focusSession(s);
              setMiss(why);
            }}
            title="Focus its tab"
          >
            <span className={`dot ${s.state}`} />
            <span className="row-main">
              <span className="row-title">
                {s.tool} · {s.where}
              </span>
              <span className="row-sub">
                {s.state}
                {s.waitingFor ? ` for ${s.waitingFor}` : ''}
                {s.detail ? ` · ${s.detail}` : ''}
                {s.exitCode !== undefined ? ` · exit ${s.exitCode}` : ''}
              </span>
            </span>
          </div>
        ))}
      </Section>
      <Section title="Needs you now" count={group('now').length} open accent>
        <Cards list={group('now')} openCard={openCard} task={{ done: (id) => void taskOp('done', id), edit: (id) => void editTask(id), rm: (id) => void taskOp('rm', id) }} empty="Nothing needs you right now." />
      </Section>
      <Section title="Today" count={group('today').length} open>
        <Cards list={group('today')} openCard={openCard} task={{ done: (id) => void taskOp('done', id), edit: (id) => void editTask(id), rm: (id) => void taskOp('rm', id) }} empty="Nothing for today." />
      </Section>
      <Section title="Digest" count={group('digest').length}>
        <Cards list={group('digest')} openCard={openCard} task={{ done: (id) => void taskOp('done', id), edit: (id) => void editTask(id), rm: (id) => void taskOp('rm', id) }} empty="Empty." />
      </Section>
      <p className="muted small foot-note">Read-only view of Dev Inbox. Cards open in the browser panel; Shift+click opens your default browser.</p>
    </div>
  );
}

/** Dev Inbox is missing or too old: find one on this Mac, type a command, or install it. No JSON editing. */
function InboxSetup({ detail, incompatible, path, runInTab }: { detail: string; incompatible?: boolean; path?: string; runInTab: (cmd: string) => void }) {
  const [value, setValue] = useState('');
  const [found, setFound] = useState<InboxCandidate[]>();
  const [looking, setLooking] = useState(false);
  const use = (command: string) => void api.saveSettings({ devInbox: { enabled: true, command } });
  const find = async () => {
    setLooking(true);
    setFound(await api.inboxFind());
    setLooking(false);
  };
  return (
    <div className="inbox empty-state" data-inbox-setup={incompatible ? 'incompatible' : 'missing'}>
      <h3>{incompatible ? 'Update Dev Inbox' : 'Connect Dev Inbox'}</h3>
      <p className={incompatible ? 'notice bad' : 'muted'}>{detail}</p>
      {incompatible && path && (
        <div className="inline-form">
          <button onClick={() => runInTab(devInboxUpdate(path.replace(api.home, '~')))} data-inbox-update title={devInboxUpdate(path.replace(api.home, '~'))}>
            Update to {DEV_INBOX_REF} in a tab
          </button>
        </div>
      )}
      <div className="inline-form">
        <button onClick={find} disabled={looking} data-inbox-find>
          {looking ? 'Looking…' : 'Find Dev Inbox'}
        </button>
        <button onClick={() => api.inboxRestart()}>Check again</button>
      </div>
      {found && found.length === 0 && <p className="muted small">None found on your PATH or in the usual folders (~/dev-inbox, ~/Documents/Projects/dev-inbox…).</p>}
      {found?.map((c) => (
        <div key={c.command} className={`item-row ${c.ok ? '' : 'stale'}`} data-inbox-candidate={c.ok ? 'ok' : 'old'}>
          <span className="row-main">
            <span className="row-title mono">{c.command}</span>
            <span className="row-sub">{c.detail}</span>
          </span>
          {c.ok && <button onClick={() => use(c.command)}>Use</button>}
        </div>
      ))}
      <p className="muted small">Or type how to run it:</p>
      <div className="inline-form">
        <input value={value} placeholder="node ~/dev-inbox/dist/cli.js" spellCheck={false} onChange={(e) => setValue(e.target.value)} />
        <button disabled={!value.trim()} onClick={() => use(value.trim())}>
          Use
        </button>
      </div>
      <p className="muted small">Already have ~/dev-inbox from an older guide? Move it to {DEV_INBOX_REF} (works on main or an older tag):</p>
      <pre>{devInboxUpdate()}</pre>
      <p className="muted small">Not installed yet? Run this once in a tab (Node 22 or newer):</p>
      <pre>{DEV_INBOX_INSTALL}</pre>
      <p className="muted small">Then click Check again. ViperTerm runs it by its full path, so no npm link is needed.</p>
    </div>
  );
}

function Section({ title, count, open, accent, children }: { title: string; count: number; open?: boolean; accent?: boolean; children: React.ReactNode }) {
  const [shown, setShown] = useState(!!open);
  return (
    <section className="section">
      <header onClick={() => setShown(!shown)} className={accent && count ? 'accent' : ''}>
        <span>{shown ? '▾' : '▸'}</span> {title} <span className="count">{count}</span>
      </header>
      {shown && <div>{children}</div>}
    </section>
  );
}

function Cards({ list, openCard, empty, task }: { list: InboxCard[]; openCard: (c: InboxCard) => void; empty: string; task?: { done: (id: string) => void; edit: (id: string) => void; rm: (id: string) => void } }) {
  if (!list.length) return <div className="muted small">{empty}</div>;
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };
  return (
    <>
      {list.map((c) => {
        const tid = taskIdOf(c);
        return (
          <div key={c.id} className={`item-row card ${c.url ? 'link' : ''} ${c.kind ? `kind-${c.kind}` : ''}`} onClick={() => (tid && !c.url && task ? task.edit(tid) : openCard(c))} title={c.task?.description ?? c.url ?? ''} data-card-kind={c.kind}>
            {c.task && <span className={`prio ${c.task.priority.toLowerCase()}`}>{c.task.priority}</span>}
            <span className="row-main">
              <span className="row-title">{c.title}</span>
              <span className="row-sub">
                {c.category && (
                  <span className="card-cat" data-card-category>
                    {c.category}
                  </span>
                )}
                {c.ref ? `${c.ref} · ` : ''}
                {c.reason}
              </span>
            </span>
            {tid && task && (
              <span className="link-actions" data-task-actions>
                <button className="icon" title="Done" onClick={stop(() => task.done(tid))}>
                  ✓
                </button>
                <button className="icon" title="Edit" onClick={stop(() => task.edit(tid))}>
                  ✎
                </button>
                <button className="icon" title="Delete" onClick={stop(() => window.confirm(`Delete the task "${c.title}"?`) && task.rm(tid))}>
                  ✕
                </button>
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}

/** Local date and time inputs from an ISO time. */
const localParts = (iso?: string, dateOnly?: boolean): { date: string; time: string } => {
  if (!iso) return { date: '', time: '' };
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time: dateOnly ? '' : `${p(d.getHours())}:${p(d.getMinutes())}` };
};

/** Your own task: title, priority, severity, due date (and time), goal, link, description. Saved by Dev Inbox. */
function TaskForm({ initial, onSave, onCancel }: { initial?: TaskRecord; onSave: (t: TaskInput) => Promise<string | undefined>; onCancel: () => void }) {
  const start = localParts(initial?.due, initial?.dueDateOnly);
  const [t, setT] = useState<TaskInput>({ title: initial?.title ?? '', priority: initial?.priority ?? 'P3', severity: initial?.severity ?? '', description: initial?.description ?? '', link: initial?.link ?? '', goal: initial?.goal ?? '' });
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (k: keyof TaskInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setT({ ...t, [k]: e.target.value });
  const save = async () => {
    if (!t.title?.trim()) return setError('A task needs a title.');
    if (t.link && !/^https?:\/\/\S+$/i.test(t.link.trim())) return setError('The link must start with http:// or https://');
    setBusy(true);
    const due = date ? (time ? `${date} ${time}` : date) : '';
    const err = await onSave({ ...t, title: t.title.trim(), link: t.link?.trim(), due });
    setBusy(false);
    setError(err);
  };
  return (
    <form
      className="task-form"
      data-task-form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <h4>{initial ? 'Edit task' : 'New task'}</h4>
      <input autoFocus value={t.title} placeholder="What needs doing" onChange={set('title')} data-task-title maxLength={200} />
      <div className="inline-form">
        <select value={t.priority} onChange={set('priority')} title="Priority: P1 is the most urgent">
          {['P1', 'P2', 'P3', 'P4'].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select value={t.severity} onChange={set('severity')} title="Severity: how bad if it slips">
          <option value="">severity</option>
          {['low', 'medium', 'high', 'critical'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} title="Due date" />
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={!date} title="Due time (optional: without it, the end of the day)" />
      </div>
      <input value={t.goal} placeholder="Goal (why it matters, or done when…)" onChange={set('goal')} maxLength={300} />
      <input value={t.link} placeholder="Link (ticket, MR, doc)" onChange={set('link')} spellCheck={false} />
      <textarea value={t.description} placeholder="Description" rows={3} onChange={set('description')} maxLength={4000} />
      {error && <p className="notice bad small">{error}</p>}
      <div className="inline-form">
        <button type="submit" disabled={busy} data-task-save>
          {busy ? 'Saving…' : initial ? 'Save' : 'Add task'}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <p className="muted small">Stored on this Mac by Dev Inbox (dev-inbox task list). Due soon or overdue: it moves to Needs you now.</p>
    </form>
  );
}

/** The browser panel: a URL bar here; the page itself is a native view placed over the area below it. */
function BrowserView({ state, covered, width, browser, inboxEnabled }: { inboxEnabled: boolean; state: BrowserState; covered: boolean; width: number; browser: BrowserSettings }) {
  const area = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState(state.url);
  useEffect(() => setUrl(state.url), [state.url]);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const send = () => {
      if (covered || !state.url) return api.browserHide();
      const r = el.getBoundingClientRect();
      api.browserShow({ x: r.left, y: r.top, width: r.width, height: r.height });
    };
    send();
    const ro = new ResizeObserver(send);
    ro.observe(el);
    window.addEventListener('resize', send);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', send);
    };
  }, [covered, width, state.url]);
  useEffect(() => () => api.browserHide(), []);
  return (
    <div className="browser">
      <div className="browser-bar">
        <button disabled={!state.canGoBack} onClick={() => api.browserBack()} title="Back">
          ‹
        </button>
        <button disabled={!state.canGoForward} onClick={() => api.browserForward()} title="Forward">
          ›
        </button>
        <button onClick={() => api.browserReload()} title="Reload">
          {state.loading ? '✕' : '↻'}
        </button>
        <input
          value={url}
          placeholder="URL or search"
          spellCheck={false}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && url.trim()) api.browserNavigate(normalizeUrl(url));
          }}
          onFocus={(e) => e.target.select()}
        />
        <button onClick={() => copyLink(state.requested ?? state.url)} disabled={!state.url} title={state.requested ? `Copy the page you asked for: ${state.requested}` : 'Copy link'}>
          ⧉
        </button>
        <button onClick={() => api.browserOpenExternal()} title={state.requested ? `Open the page you asked for in your default browser: ${state.requested}` : 'Open in your default browser'}>
          ↗
        </button>
      </div>
      {state.sso && <SsoNotice sso={state.sso} browser={browser} />}
      {state.error && (
        <div className="notice bad browser-error" data-browser-error>
          Could not open {state.error.url}: {state.error.text}.{' '}
          <a onClick={() => api.browserNavigate(state.error!.url)}>Retry</a> · <a onClick={() => api.openExternal(state.error!.url)}>Open in default browser</a> · <a onClick={() => copyLink(state.error!.url)}>Copy link</a>
        </div>
      )}
      <div className="browser-area" ref={area}>
        {!state.url && (
          <div className="browser-empty muted">
            <p>Shift+Cmd+click a link in the terminal{inboxEnabled ? ', or click an inbox card,' : ''} to open it here.</p>
            <p className="small">Its own cookie store. Sign-ins stay until you clear them.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The company sign-in refused the panel. That is the provider's rule (a managed device or an approved
 * browser), so ViperTerm does not get around it: it opens the page you asked for where it works.
 */
function SsoNotice({ sso, browser }: { sso: NonNullable<BrowserState['sso']>; browser: BrowserSettings }) {
  const host = (() => {
    try {
      return new URL(sso.requested).host;
    } catch {
      return '';
    }
  })();
  const always = !!host && browser.external.includes(host.toLowerCase());
  const [signIn, setSignIn] = useState<SignInStatus>();
  const microsoft = isEntraHost(`https://${sso.provider}/`);
  useEffect(() => void api.browserSignIn().then(setSignIn), [sso]);
  const entraText = signIn ? entraLine(signIn) : undefined;
  const copyReport = async () => {
    const a = await api.about();
    void navigator.clipboard.writeText(ssoReport(sso, { version: a.version, electron: a.electron }, microsoft ? entraText : undefined));
    window.dispatchEvent(new CustomEvent('vt-toast', { detail: 'Details copied: no cookies or tokens' }));
  };
  const copyIt = () => {
    void navigator.clipboard.writeText(IT_REQUEST);
    window.dispatchEvent(new CustomEvent('vt-toast', { detail: 'Request for IT copied' }));
  };
  return (
    <div className="notice bad browser-error" data-browser-sso>
      <b>The sign-in for {host || 'this page'} does not allow this embedded browser</b>: {sso.reason}
      {sso.code ? ` (${sso.code})` : ''}. This is a rule of your company's sign-in.
      {microsoft && signIn && (
        <p className="small" data-sso-entra>
          {signIn.entra.available && signIn.entra.last?.ok && signIn.entra.last.headers.length
            ? 'This Mac’s Microsoft sign-in was used for the panel, and the company still refuses it: ask IT whether the policy can allow ViperTerm, or open the page outside.'
            : signIn.entra.available
              ? 'This Mac’s Microsoft sign-in is available, but gave no sign-in for the panel. Reload once; if it stays, open the page outside.'
              : 'The panel can sign in with this Mac’s Microsoft sign-in (Company Portal or Platform SSO) once IT allows ViperTerm. '}
          {!signIn.entra.available && <a onClick={copyIt} data-sso-it>Copy the request for IT</a>}
        </p>
      )}
      <div className="inline-form">
        <button onClick={() => api.browserOpenExternal()} data-sso-open>
          Open in {browser.app || 'default browser'} ↗
        </button>
        <BrowserPick value={browser.app} onChange={(app) => void api.saveSettings({ browser: { ...browser, app } })} />
      </div>
      <div className="small">
        {host && !always && (
          <>
            <a onClick={() => void api.saveSettings({ browser: { ...browser, external: [...browser.external, host.toLowerCase()] } })} data-sso-always>
              Always open {host} outside
            </a>{' '}
            ·{' '}
          </>
        )}
        <a onClick={() => copyLink(sso.requested)}>Copy link</a> · <a onClick={() => void copyReport()} title="For the service owner: host, provider, error code. No cookies, no tokens.">Copy details for the service owner</a>
      </div>
    </div>
  );
}

/** One line on the Mac's Microsoft SSO extension, for the Guide and the report. */
export function entraLine(s: SignInStatus): string {
  const e = s.entra;
  if (!e.enabled) return 'off in settings (browser.entraSso)';
  if (e.module === 'missing') return `not in this build (${e.detail ?? 'module missing'})`;
  if (!e.available) return 'not available: no Company Portal or Platform SSO on this Mac, or ViperTerm is not on its allow list';
  if (!e.last) return 'available; not used yet';
  return e.last.ok ? `available; last sign-in ${e.last.headers.length ? `added ${e.last.headers.join(', ')}` : 'added nothing'}` : `available; last request failed: ${e.last.error}`;
}

/** Copies a link and says so briefly. */
export function copyLink(url: string): void {
  if (!url) return;
  void navigator.clipboard.writeText(url);
  window.dispatchEvent(new CustomEvent('vt-toast', { detail: 'Link copied' }));
}

/** The same three ways to open a link, on every row: here, in your default browser, or copied. */
export function LinkActions({ url, onPanel, onExternal }: { url: string; onPanel: () => void; onExternal: () => void }) {
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };
  return (
    <span className="link-actions" data-link-actions>
      <button className="icon" title="Open in ViperTerm" onClick={stop(onPanel)}>
        ▣
      </button>
      <button className="icon" title="Open in default browser" onClick={stop(onExternal)}>
        ↗
      </button>
      <button className="icon" title="Copy link" onClick={stop(() => copyLink(url))}>
        ⧉
      </button>
    </span>
  );
}

const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : `${Math.round(s / 3600)}h ago`;
};
const dur = (ms: number) => (ms < 1000 ? `${ms}ms` : ms < 60000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`);

/** Every command from every tab, newest first. Click to jump to it. */
function ActivityView({ list, show }: { list: ActivityEntry[]; show: (e: ActivityEntry) => void }) {
  const [failedOnly, setFailedOnly] = useState(false);
  const shown = list.filter((e) => !failedOnly || (e.exit !== undefined && e.exit !== 0));
  return (
    <div className="inbox">
      <div className="inbox-actions">
        <button className={failedOnly ? 'on' : ''} onClick={() => setFailedOnly(!failedOnly)}>
          {failedOnly ? 'Showing failed' : 'Only failed'}
        </button>
        <span className="muted small" style={{ alignSelf: 'center' }}>
          {list.length} commands this session
        </span>
      </div>
      {shown.length === 0 && <div className="muted small">Commands you run show here, with exit code and duration.</div>}
      {shown.map((e) => {
        const failed = e.exit !== undefined && e.exit !== 0;
        return (
          <div key={e.key} className="item-row" onClick={() => show(e)} title="Jump to this command">
            <span className={`dot ${failed ? 'failed' : 'done'}`} />
            <span className="row-main">
              <span className="row-title mono">{e.text ?? '(command)'}</span>
              <span className="row-sub">
                {failed ? `exit ${e.exit}` : 'ok'} · {dur(e.end - e.start)} · {ago(e.end)}
                {e.cwd ? ` · ${e.cwd.split('/').pop()}` : ''}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Environment links: pick an environment and a component, open Argo CD, logs or the app. */
type Preview = { file: string; parsed: ParsedProfile };

/** Profile bar: pick whose environments you see, import a team profile (with a preview), export, revert. */
function ProfileBar({ settings, active }: { settings: Settings; active?: StoredProfile }) {
  const [preview, setPreview] = useState<Preview>();
  const [note, setNote] = useState<string>();
  const save = (patch: Partial<Settings>) => void api.saveSettings(patch);
  const importFile = async () => {
    setNote(undefined);
    const r = await api.profileOpen();
    if (!r) return;
    if (r.error) return setNote(r.error);
    const parsed = parseProfile(r.text, { includeInbox: settings.devInbox.enabled });
    if (!settings.devInbox.enabled && parsed.profile) {
      const saved = settings.profiles.find((x) => x.id === parsed.profile!.id);
      if (saved?.inbox) parsed.profile.inbox = saved.inbox;
    }
    setPreview({ file: r.file, parsed });
  };
  const exportActive = async () => {
    let profile;
    if (active) {
      profile = profileForExport(active, settings.devInbox.enabled);
    } else {
      const name = window.prompt('Team profile name (colleagues see it when they import)', 'My team');
      if (!name) return;
      profile = exportProfile({ id: slug(name), name }, settings.environments);
    }
    const file = await api.profileSave(profile.id, `${JSON.stringify(profile, null, 2)}\n`);
    if (file) setNote(`Saved ${file}. It has no tokens, cookies or personal links. Check the URLs before you share it.`);
  };
  const apply = () => {
    const p = preview?.parsed.profile;
    if (!p) return;
    save({ profiles: applyProfile(settings.profiles, p), activeProfile: p.id });
    setPreview(undefined);
    setNote(`${p.name} (revision ${p.revision}) is active.`);
  };
  const p = preview?.parsed.profile;
  const before = p ? settings.profiles.find((x) => x.id === p.id) : undefined;
  const diff = p ? diffProfile(before, p) : undefined;
  const line = (label: string, c: { added: string[]; removed: string[]; changed: string[] }) =>
    c.added.length + c.removed.length + c.changed.length > 0 && (
      <li key={label}>
        {label}: {[c.added.length && `+${c.added.length} new`, c.changed.length && `${c.changed.length} changed`, c.removed.length && `−${c.removed.length} removed`].filter(Boolean).join(', ')}
        {c.removed.length > 0 && <span className="muted"> ({c.removed.slice(0, 4).join(', ')}{c.removed.length > 4 ? '…' : ''})</span>}
      </li>
    );
  return (
    <div className="profile-bar" data-profile-bar>
      <div className="inline-form">
        <select value={settings.activeProfile} onChange={(e) => save({ activeProfile: e.target.value })} data-profile-select title="Whose environments to show">
          <option value="">My environments</option>
          {settings.profiles.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} · r{x.revision}
            </option>
          ))}
        </select>
        <button onClick={importFile} title="Import a team profile file">Import…</button>
        <button onClick={exportActive} title="Save these environments as a profile file to share">Export…</button>
        {active?.previous && (
          <button onClick={() => save({ profiles: revertProfile(settings.profiles, active.id) })} title={`Back to revision ${active.previous.revision}`}>
            Revert
          </button>
        )}
        {active && (
          <button className="icon" title={`Remove ${active.name}`} onClick={() => window.confirm(`Remove the profile ${active.name}?`) && save({ profiles: settings.profiles.filter((x) => x.id !== active.id), activeProfile: '' })}>
            ✕
          </button>
        )}
      </div>
      {active?.description && <p className="muted small">{active.description}</p>}
      {note && <p className="notice small">{note}</p>}
      {preview && (
        <div className="profile-preview" data-profile-preview>
          {preview.parsed.errors.length > 0 ? (
            <>
              <h4>Cannot import {preview.file.split('/').pop()}</h4>
              <ul>{preview.parsed.errors.map((e) => <li key={e} className="bad">{e}</li>)}</ul>
            </>
          ) : (
            p &&
            diff && (
              <>
                <h4>
                  {before ? `Update ${p.name}: revision ${before.revision} → ${p.revision}` : `Add ${p.name} (revision ${p.revision})`}
                </h4>
                <p className="muted small">
                  {p.environments.list.length} environments · {p.environments.components.length} components · {p.environments.links.length} link templates
                  {p.links?.length ? ` · ${p.links.length} team links` : ''}
                </p>
                {diff.same ? (
                  <p className="small">Same as the profile you have: importing changes nothing.</p>
                ) : (
                  <ul className="small">
                    {line('Environments', diff.environments)}
                    {line('Components', diff.components)}
                    {line('Link templates', diff.links)}
                    {line('Team links', diff.teamLinks)}
                    {line('Folder rules (auto-pick)', diff.folders)}
                    {diff.details.map((d) => <li key={d}>{d}</li>)}
                  </ul>
                )}
                {preview.parsed.warnings.length > 0 && (
                  <ul className="small warn">{preview.parsed.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                )}
                {p.folders?.length ? <p className="muted small">Picked automatically in folders containing: {p.folders.join(', ')}</p> : null}
                {settings.devInbox.enabled && p.inbox ? <p className="muted small" data-profile-inbox>Dev Inbox defaults: {inboxSummary(p.inbox)}. Setup in the Inbox panel uses them; each person types only their own tokens.</p> : null}
                <p className="muted small">Profiles carry no tokens, cookies, personal links, commands or deploy patterns. Your own environments and deploy settings stay as they are.</p>
              </>
            )
          )}
          <div className="inline-form">
            {p && <button onClick={apply} data-profile-apply>{diff?.same ? 'Use it' : before ? 'Replace and use' : 'Add and use'}</button>}
            {!p && <button onClick={importFile} data-profile-retry>Choose another file…</button>}
            <button onClick={() => setPreview(undefined)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function EnvsView({ envs, guess, open, insertExample, settings, active }: { envs: EnvSettings; guess?: string; open: (l: ResolvedLink, where?: 'panel' | 'external') => void; insertExample: () => void; settings: Settings; active?: StoredProfile }) {
  const [env, setEnv] = useState(() => localStorage.getItem('env') ?? envs.list[0]?.name ?? '');
  const [component, setComponent] = useState(guess ?? '');
  useEffect(() => {
    if (guess) setComponent(guess);
  }, [guess]);
  useEffect(() => localStorage.setItem('env', env), [env]);
  useEffect(() => {
    if (envs.list.length && !envs.list.some((e) => e.name === env)) setEnv(envs.list[0].name);
  }, [envs, env]);
  if (!envs.list.length || !envs.links.length) {
    return (
      <div className="inbox">
        <ProfileBar key={String(settings.devInbox.enabled)} settings={settings} active={active} />
        <div className="empty-state">
          <h3>Environment links</h3>
          <p className="muted">
            Open Argo CD, logs, dashboards or the app itself for an environment and a component, with one click or <code>vt env staging payments-api</code>. No API token needed: ViperTerm only opens the page, and you sign in once in the browser panel. Got a team profile? Click <b>Import…</b>.
          </p>
          <pre>{`"environments": {
  "list": ["dev", "staging", "prod"],
  "components": ["payments-api", "web-app"],
  "links": [
    { "name": "Argo CD", "url": "https://argocd.example.com/applications/{component}-{env}" },
    { "name": "Logs", "url": "https://grafana.example.com/explore?var-app={component}&var-env={env}" },
    { "name": "App", "url": "https://{component}.{env}.example.com/health" }
  ]
}`}</pre>
          <div className="inline-form">
            <button onClick={insertExample}>Insert this example</button>
            <button onClick={() => api.openSettingsFile()}>Open settings file</button>
          </div>
        </div>
      </div>
    );
  }
  const choices = componentsFor(envs, env);
  const known = envs.components.find((c) => c.name === component);
  const elsewhere = known && !choices.includes(known) ? envs.list.filter((e) => componentsFor(envs, e.name).includes(known)).map((e) => e.name) : [];
  const links = linksFor(envs, env, component || undefined);
  const missing = component && known ? missingLinks(envs, env, component) : [];
  return (
    <div className="inbox">
      <ProfileBar key={String(settings.devInbox.enabled)} settings={settings} active={active} />
      <div className="chips">
        {envs.list.map((e) => (
          <button key={e.name} className={`chip ${e.name === env ? 'on' : ''} ${/prod/i.test(e.name) ? 'prod' : ''}`} onClick={() => setEnv(e.name)}>
            {e.name}
          </button>
        ))}
      </div>
      <div className="inline-form">
        <input list="vt-components" value={component} placeholder={`component (${choices.length} in ${env})`} spellCheck={false} onChange={(e) => setComponent(e.target.value)} data-component-input />
        <datalist id="vt-components">
          {choices.map((c) => (
            <option key={c.name} value={c.name} />
          ))}
        </datalist>
      </div>
      {guess && <p className="muted small">From this tab's folder: {guess}</p>}
      {elsewhere.length > 0 && (
        <div className="notice small" data-not-in-env>
          {component} does not run in {env}. It runs in:{' '}
          {elsewhere.map((e) => (
            <a key={e} onClick={() => setEnv(e)}>
              {e}{' '}
            </a>
          ))}
        </div>
      )}
      {links.length === 0 && !elsewhere.length && !missing.length && (
        <div className="muted small">{component ? 'No link fits. Check the templates: every {placeholder} needs a value.' : 'Pick a component: the links need {component}.'}</div>
      )}
      {missing.map((m) => (
        <div key={m.name} className="item-row stale" data-env-missing={m.name} title="The team profile has no value for this pair, so the link is not built (it would show other components or environments).">
          <span className="row-main">
            <span className="row-title">{m.name}</span>
            <span className="row-sub">
              Cannot open for {component} in {env}: missing {m.missing.map((x) => `{${x}}`).join(', ')}. Add it to the profile ({m.missing.map((x) => `vars.${x}`).join(', ')} on {component} or {env}).
            </span>
          </span>
        </div>
      ))}
      {links.map((l) => (
        <div key={l.name} className="item-row link" onClick={() => open(l)} title={l.url} data-env-link={l.name}>
          <span className="row-main">
            <span className="row-title">{l.name}</span>
            <span className="row-sub mono">{l.url}</span>
          </span>
          <LinkActions url={l.url} onPanel={() => open(l, 'panel')} onExternal={() => open(l, 'external')} />
        </div>
      ))}
      <p className="muted small foot-note">{active ? `From the team profile ${active.name}. ` : 'Templates live in settings under "environments". '}Click opens {settings.links === 'browser' ? 'the browser panel' : 'your default browser'}; after a sign-in it comes back to this page.</p>
    </div>
  );
}
