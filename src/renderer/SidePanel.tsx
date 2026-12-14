import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { linksFor, type EnvSettings, type ResolvedLink } from '../shared/envs.js';
import { normalizeUrl } from '../shared/osc.js';
import type { BrowserState, InboxStatus } from '../shared/types.js';
import { api } from './api.js';
import { GuideView, LinksView, type GuideState } from './Guide.js';
import type { InboxCard, InboxSession, InboxState } from './inbox.js';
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
  openEnvLink: (l: ResolvedLink) => void;
  insertEnvExample: () => void;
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
        <button className={props.view === 'inbox' ? 'on' : ''} onClick={() => props.setView('inbox')}>
          Inbox
        </button>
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
      {props.view === 'browser' && <BrowserView state={props.browser} covered={props.browserCovered} width={props.width} />}
      {props.view === 'activity' && <ActivityView list={props.activity} show={props.showCommand} />}
      {props.view === 'links' && <LinksView bookmarks={props.bookmarks} open={props.openLink} currentPage={props.browser.url ? { url: props.browser.url, title: props.browser.title } : undefined} />}
      {props.view === 'guide' && <GuideView g={props.guide} runInTab={props.runInTab} insertEnvExample={props.insertEnvExample} installSkills={props.installSkills} openView={props.setView} />}
      {props.view === 'envs' && <EnvsView envs={props.envs} guess={props.guessComponent} open={props.openEnvLink} insertExample={props.insertEnvExample} />}
    </aside>
  );
}

function InboxView({ inbox, status, inboxCommand, runInTab, openCard, focusSession }: Parameters<typeof SidePanel>[0]) {
  const [miss, setMiss] = useState<string>();
  const cards = [...inbox.cards.values()].sort((a, b) => b.at.localeCompare(a.at));
  const sessions = [...inbox.sessions.values()].sort((a, b) => b.at.localeCompare(a.at));
  const group = (bucket: InboxCard['bucket']) => cards.filter((c) => c.bucket === bucket);
  const cmd = inboxCommand ?? 'dev-inbox';
  const actions = (
    <div className="inbox-actions">
      <button onClick={() => runInTab(cmd)} title="The full Dev Inbox in a new tab">Full inbox</button>
      <button onClick={() => runInTab(`${cmd} wizard`)} title="Connect GitLab, Jira and more">Setup</button>
      <button onClick={() => runInTab(`${cmd} doctor`)} title="What works and what to fix">Doctor</button>
      <button onClick={() => api.inboxRestart()} title="Restart the event stream">↻</button>
    </div>
  );
  if (status.state === 'off') {
    return (
      <div className="inbox empty-state">
        <p>Dev Inbox is turned off in settings.</p>
        <button onClick={() => api.saveSettings({ devInbox: { enabled: true } })}>Turn on</button>
      </div>
    );
  }
  if (status.state === 'missing') return <InboxSetup detail={status.detail} />;
  return (
    <div className="inbox">
      {actions}
      {status.state === 'error' && (
        <div className="notice bad">
          Dev Inbox stopped: {status.detail}. Retrying. <a onClick={() => runInTab(`${cmd} doctor`)}>Run doctor</a>
        </div>
      )}
      {status.state === 'starting' && <div className="notice">Connecting to Dev Inbox…</div>}
      {cards.some((c) => c.synthetic) && (
        <div className="notice synthetic">
          SYNTHETIC DATA: no real sources are connected yet. <a onClick={() => runInTab(`${cmd} wizard`)}>Connect GitLab or Jira</a>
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
        <Cards list={group('now')} openCard={openCard} empty="Nothing needs you right now." />
      </Section>
      <Section title="Today" count={group('today').length} open>
        <Cards list={group('today')} openCard={openCard} empty="Nothing for today." />
      </Section>
      <Section title="Digest" count={group('digest').length}>
        <Cards list={group('digest')} openCard={openCard} empty="Empty." />
      </Section>
      <p className="muted small foot-note">Read-only view of Dev Inbox. Cards open in the browser panel; Shift+click opens your default browser.</p>
    </div>
  );
}

function InboxSetup({ detail }: { detail: string }) {
  const [value, setValue] = useState('');
  return (
    <div className="inbox empty-state">
      <h3>Connect Dev Inbox</h3>
      <p className="muted">{detail}</p>
      <ol className="steps">
        <li>
          Install it once:
          <pre>{`git clone https://github.com/nokibuzz/dev-inbox.git
cd dev-inbox && npm ci && npm run build && npm link`}</pre>
        </li>
        <li>Or tell ViperTerm how to run it:</li>
      </ol>
      <div className="inline-form">
        <input value={value} placeholder="node ~/dev-inbox/dist/cli.js" spellCheck={false} onChange={(e) => setValue(e.target.value)} />
        <button disabled={!value.trim()} onClick={() => api.saveSettings({ devInbox: { enabled: true, command: value.trim() } })}>
          Save
        </button>
      </div>
      <button className="link" onClick={() => api.inboxRestart()}>
        I installed it, check again
      </button>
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

function Cards({ list, openCard, empty }: { list: InboxCard[]; openCard: (c: InboxCard) => void; empty: string }) {
  if (!list.length) return <div className="muted small">{empty}</div>;
  return (
    <>
      {list.map((c) => (
        <div key={c.id} className={`item-row card ${c.url ? 'link' : ''}`} onClick={() => openCard(c)} title={c.url ?? ''}>
          <span className="row-main">
            <span className="row-title">{c.title}</span>
            <span className="row-sub">
              {c.ref ? `${c.ref} · ` : ''}
              {c.reason}
            </span>
          </span>
        </div>
      ))}
    </>
  );
}

/** The browser panel: a URL bar here; the page itself is a native view placed over the area below it. */
function BrowserView({ state, covered, width }: { state: BrowserState; covered: boolean; width: number }) {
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
        <button onClick={() => api.browserOpenExternal()} title="Open in your default browser">
          ↗
        </button>
      </div>
      <div className="browser-area" ref={area}>
        {!state.url && (
          <div className="browser-empty muted">
            <p>Cmd+click a link in the terminal, or click an inbox card, to open it here.</p>
            <p className="small">Its own cookie store. Sign-ins stay until you clear them.</p>
          </div>
        )}
      </div>
    </div>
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
function EnvsView({ envs, guess, open, insertExample }: { envs: EnvSettings; guess?: string; open: (l: ResolvedLink) => void; insertExample: () => void }) {
  const [env, setEnv] = useState(() => localStorage.getItem('env') ?? envs.list[0]?.name ?? '');
  const [component, setComponent] = useState(guess ?? '');
  useEffect(() => {
    if (guess) setComponent(guess);
  }, [guess]);
  useEffect(() => localStorage.setItem('env', env), [env]);
  if (!envs.list.length || !envs.links.length) {
    return (
      <div className="inbox empty-state">
        <h3>Environment links</h3>
        <p className="muted">
          Open Argo CD, logs, dashboards or the app itself for an environment and a component, with one click or <code>vt env staging payments-api</code>. No API token needed: ViperTerm only opens the page, and you sign in once in the browser panel.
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
    );
  }
  const links = linksFor(envs, env, component || undefined);
  return (
    <div className="inbox">
      <div className="chips">
        {envs.list.map((e) => (
          <button key={e.name} className={`chip ${e.name === env ? 'on' : ''} ${/prod/i.test(e.name) ? 'prod' : ''}`} onClick={() => setEnv(e.name)}>
            {e.name}
          </button>
        ))}
      </div>
      <div className="inline-form">
        <input list="vt-components" value={component} placeholder="component" spellCheck={false} onChange={(e) => setComponent(e.target.value)} />
        <datalist id="vt-components">
          {envs.components.map((c) => (
            <option key={c.name} value={c.name} />
          ))}
        </datalist>
      </div>
      {guess && <p className="muted small">From this tab's folder: {guess}</p>}
      {links.length === 0 && (
        <div className="muted small">{component ? 'No link fits. Check the templates: every {placeholder} needs a value.' : 'Pick a component: the links need {component}.'}</div>
      )}
      {links.map((l) => (
        <div key={l.name} className="row link" onClick={() => open(l)} title={l.url}>
          <span className="row-main">
            <span className="row-title">{l.name}</span>
            <span className="row-sub mono">{l.url}</span>
          </span>
        </div>
      ))}
      <p className="muted small foot-note">Templates live in settings under "environments". Opens in the browser panel; after a sign-in it comes back to this page.</p>
    </div>
  );
}
