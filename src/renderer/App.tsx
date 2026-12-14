import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { mapPanes, neighbor, paneIds, removePane, setRatio, splitPane } from '../shared/layout.js';
import { agentMatchesTool } from '../shared/osc.js';
import type { BrowserState, InboxStatus, LayoutNode, MenuAction, SavedSession, Settings, ThemeName } from '../shared/types.js';
import { api } from './api.js';
import { FindBar } from './FindBar.js';
import { applyEvent, emptyInbox, needsYou, type InboxCard, type InboxSession, type InboxState } from './inbox.js';
import { LayoutView } from './LayoutView.js';
import { Palette, type PaletteItem } from './Palette.js';
import { SidePanel, type SideView } from './SidePanel.js';
import { settingsRef, Terminals, type PaneStatus, type TermPane } from './terminals.js';
import { applyUiTheme } from './themes.js';

interface Tab {
  id: string;
  layout: LayoutNode;
  active: string;
}

let seq = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

const STATUS_RANK: PaneStatus[] = ['attention', 'your-turn', 'failed', 'working', 'running', 'done', 'idle', 'exited'];
const STATUS_TEXT: Record<PaneStatus, string> = { attention: 'needs you', 'your-turn': 'your turn', failed: 'failed', working: 'working', running: 'running', done: 'done', idle: '', exited: 'exited' };

export function App({ initialSettings }: { initialSettings: Settings }) {
  const [settings, setSettings] = useState(initialSettings);
  settingsRef.current = settings;
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeTab, setActiveTab] = useState(0);
  const [side, setSide] = useState<SideView | undefined>(() => (localStorage.getItem('side') as SideView | null) ?? undefined);
  const [sideWidth, setSideWidth] = useState(() => Number(localStorage.getItem('sideWidth')) || 400);
  const [palette, setPalette] = useState<'commands' | 'history'>();
  const [history, setHistory] = useState<string[]>([]);
  const [findFor, setFindFor] = useState<string>();
  const [inbox, setInbox] = useState<InboxState>(emptyInbox);
  const inboxRef = useRef(inbox);
  inboxRef.current = inbox;
  const [inboxStatus, setInboxStatus] = useState<InboxStatus>({ state: 'off' });
  const [inboxCommand, setInboxCommand] = useState<string>();
  const [browser, setBrowser] = useState<BrowserState>({ url: '', title: '', loading: false, canGoBack: false, canGoForward: false });
  const [focused, setFocused] = useState(document.hasFocus());
  const [, tick] = useState(0);

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeRef = useRef(activeTab);
  activeRef.current = activeTab;
  const focusedRef = useRef(focused);
  focusedRef.current = focused;
  const sideRef = useRef(side);
  sideRef.current = side;

  const openLinkRef = useRef<(url: string, external: boolean) => void>(() => {});
  const closePaneRef = useRef<(id: string, kill: boolean) => void>(() => {});

  const terminals = useMemo(
    () =>
      new Terminals({
        isSeen: (id) => {
          const t = tabsRef.current[activeRef.current];
          return focusedRef.current && !!t && t.active === id;
        },
        openLink: (url, event) => {
          if (!event.metaKey) return;
          openLinkRef.current(url, event.shiftKey);
        },
        onExit: (id) => closePaneRef.current(id, false),
      }),
    [],
  );
  useSyncExternalStore(terminals.subscribe, () => terminals.version);

  // ---- tabs and panes ----
  const createPane = useCallback((opts: { cwd?: string; input?: string } = {}) => {
    const id = newId('p');
    terminals.create(id, settingsRef.current!, opts);
    return id;
  }, [terminals]);

  const activeTabObj = tabs[activeTab];
  const activePane = activeTabObj ? terminals.get(activeTabObj.active) : undefined;

  const newTab = useCallback((opts: { cwd?: string; input?: string } = {}) => {
    const cwd = opts.cwd ?? (() => {
      const t = tabsRef.current[activeRef.current];
      return t ? terminals.get(t.active)?.cwd : undefined;
    })();
    const id = createPane({ ...opts, cwd });
    setTabs((ts) => {
      const next = [...ts, { id: newId('t'), layout: { type: 'pane', id } as LayoutNode, active: id }];
      setActiveTab(next.length - 1);
      return next;
    });
  }, [createPane, terminals]);

  const focusPane = useCallback((id: string) => {
    const ts = tabsRef.current;
    const ti = ts.findIndex((t) => paneIds(t.layout).includes(id));
    if (ti < 0) return false;
    setActiveTab(ti);
    setTabs((cur) => cur.map((t, i) => (i === ti ? { ...t, active: id } : t)));
    const p = terminals.get(id);
    p?.seen();
    setTimeout(() => p?.focus(), 0);
    return true;
  }, [terminals]);

  const closePane = useCallback((id: string, kill: boolean) => {
    setTabs((ts) => {
      const ti = ts.findIndex((t) => paneIds(t.layout).includes(id));
      if (ti < 0) return ts;
      const t = ts[ti];
      const layout = removePane(t.layout, id);
      terminals.dispose(id, kill);
      if (findFor === id) setFindFor(undefined);
      if (!layout) {
        const next = ts.filter((_, i) => i !== ti);
        if (!next.length) {
          window.close();
          return next;
        }
        setActiveTab((a) => Math.min(a > ti ? a - 1 : a, next.length - 1));
        return next;
      }
      const ids = paneIds(layout);
      return ts.map((x, i) => (i === ti ? { ...x, layout, active: ids.includes(x.active) ? x.active : ids[0] } : x));
    });
  }, [terminals, findFor]);
  closePaneRef.current = closePane;

  const split = useCallback((dir: 'row' | 'column') => {
    const t = tabsRef.current[activeRef.current];
    if (!t) return;
    const cwd = terminals.get(t.active)?.cwd;
    const id = createPane({ cwd });
    setTabs((ts) => ts.map((x, i) => (i === activeRef.current ? { ...x, layout: splitPane(x.layout, x.active, dir, id, cwd), active: id } : x)));
  }, [createPane, terminals]);

  const runInTab = useCallback((command: string) => newTab({ input: command }), [newTab]);

  // ---- links, inbox cards, sessions ----
  const openLink = useCallback((url: string, other: boolean) => {
    const target = settingsRef.current!.links;
    const useBrowser = other ? target !== 'browser' : target === 'browser';
    if (useBrowser && /^https?:\/\//i.test(url)) {
      setSide('browser');
      api.browserNavigate(url);
    } else api.openExternal(url);
  }, []);
  openLinkRef.current = openLink;

  const openCard = useCallback((c: InboxCard) => {
    if (c.url) openLink(c.url, false);
  }, [openLink]);

  const focusSession = useCallback((s: InboxSession): string | undefined => {
    const match = terminals.all().find((p) => s.kind === 'agent' ? agentMatchesTool(p.agent, s.tool) && (!!p.cwd && p.cwd.split('/').pop() === s.where) : !!p.cwd && p.cwd.split('/').pop() === s.where);
    if (match && focusPane(match.id)) return undefined;
    return `${s.tool} in ${s.where} is not in a ViperTerm tab.`;
  }, [terminals, focusPane]);

  // ---- settings ----
  const saveSettings = useCallback((patch: Partial<Settings>) => void api.saveSettings(patch), []);
  useEffect(() => api.onSettings((s) => setSettings(s)), []);
  useEffect(() => {
    applyUiTheme(settings.theme);
    for (const p of terminals.all()) p.applySettings(settings);
  }, [settings, terminals]);

  // ---- startup: restore the session or open one tab ----
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const saved = await api.loadSession();
      if (saved?.tabs?.length) {
        const restored: Tab[] = saved.tabs.map((st) => {
          const ids = new Map<string, string>();
          const layout = mapPanes(st.layout, (p) => {
            const id = createPane({ cwd: p.cwd });
            ids.set(p.id, id);
            return { type: 'pane', id };
          });
          const all = paneIds(layout);
          return { id: newId('t'), layout, active: (st.active && ids.get(st.active)) || all[0] };
        });
        setTabs(restored);
        setActiveTab(Math.min(saved.activeTab ?? 0, restored.length - 1));
      } else newTab({ cwd: api.home });
    })();
  }, [createPane, newTab]);

  // ---- save the session (layout and folders) ----
  useEffect(() => {
    if (!tabs.length) return;
    const handle = setTimeout(() => {
      const s: SavedSession = {
        version: 1,
        activeTab,
        tabs: tabs.map((t) => ({ active: t.active, layout: mapPanes(t.layout, (p) => ({ type: 'pane', id: p.id, cwd: terminals.get(p.id)?.cwd })) })),
      };
      api.saveSession(s);
    }, 600);
    return () => clearTimeout(handle);
  }, [tabs, activeTab, terminals, terminals.version]);

  // ---- focus the active pane, clear its badges ----
  useEffect(() => {
    if (!activePane || palette || findFor) return;
    activePane.seen();
    const h = setTimeout(() => activePane.focus(), 0);
    return () => clearTimeout(h);
  }, [activePane, palette, findFor, side]);

  useEffect(() => {
    const on = () => setFocused(true);
    const off = () => setFocused(false);
    window.addEventListener('focus', on);
    window.addEventListener('blur', off);
    return () => {
      window.removeEventListener('focus', on);
      window.removeEventListener('blur', off);
    };
  }, []);
  useEffect(() => {
    if (focused) activePane?.seen();
  }, [focused, activePane]);

  // Status dots age (working → your turn), so re-render once a second.
  useEffect(() => {
    const h = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(h);
  }, []);

  useEffect(() => localStorage.setItem('side', side ?? ''), [side]);
  useEffect(() => localStorage.setItem('sideWidth', String(sideWidth)), [sideWidth]);

  // ---- Dev Inbox ----
  useEffect(() => {
    void api.inboxStatus().then(setInboxStatus);
    void api.inboxCommand().then(setInboxCommand);
    void api.inboxLog().then((log) => setInbox(log.reduce(applyEvent, emptyInbox())));
    const a = api.onInboxEvent((e) => setInbox((s) => applyEvent(s, e)));
    const b = api.onInboxStatus((s) => {
      setInboxStatus(s);
      if (s.state === 'starting') setInbox(emptyInbox());
      void api.inboxCommand().then(setInboxCommand);
    });
    return () => {
      a();
      b();
    };
  }, []);
  useEffect(() => api.onBrowserState(setBrowser), []);
  useEffect(() => api.onFocusPane((id) => focusPane(id)), [focusPane]);

  const attentionCount = terminals.all().filter((p) => p.status() === 'attention').length;
  const nowCount = needsYou(inbox);
  useEffect(() => api.setBadge(attentionCount + nowCount), [attentionCount, nowCount]);

  // ---- menu actions ----
  const fontSize = (delta: number | 'reset') => saveSettings({ fontSize: delta === 'reset' ? 13 : Math.min(32, Math.max(8, settings.fontSize + delta)) });
  const toggleSide = (v: SideView) => setSide((s) => (s === v ? undefined : v));
  const openHistory = () => {
    void api.history().then(setHistory);
    setPalette('history');
  };

  const actions = useRef<(a: MenuAction) => void>(() => {});
  actions.current = (a: MenuAction) => {
    const t = tabsRef.current[activeRef.current];
    const pane = t ? terminals.get(t.active) : undefined;
    if (a.startsWith('tab-')) {
      const n = Number(a.slice(4)) - 1;
      const idx = n === 8 ? tabsRef.current.length - 1 : n;
      if (idx >= 0 && idx < tabsRef.current.length) setActiveTab(idx);
      return;
    }
    switch (a) {
      case 'new-tab':
        return newTab();
      case 'close':
        if (!t || !pane) return;
        if (pane.busy() && !window.confirm(`Close this pane? "${pane.label()}" is still running.`)) return;
        return closePane(t.active, true);
      case 'split-right':
        return split('row');
      case 'split-down':
        return split('column');
      case 'focus-left':
      case 'focus-right':
      case 'focus-up':
      case 'focus-down': {
        if (!t) return;
        const n = neighbor(t.layout, t.active, a.slice(6) as 'left');
        if (n) focusPane(n);
        return;
      }
      case 'next-tab':
        return setActiveTab((i) => (tabsRef.current.length ? (i + 1) % tabsRef.current.length : 0));
      case 'prev-tab':
        return setActiveTab((i) => (tabsRef.current.length ? (i - 1 + tabsRef.current.length) % tabsRef.current.length : 0));
      case 'palette':
        return setPalette((p) => (p === 'commands' ? undefined : 'commands'));
      case 'history':
        return openHistory();
      case 'toggle-inbox':
        return toggleSide('inbox');
      case 'toggle-browser':
        return toggleSide('browser');
      case 'find':
        return setFindFor(t?.active);
      case 'clear':
        return pane?.term.clear();
      case 'prompt-prev':
        return pane?.jumpPrompt(-1);
      case 'prompt-next':
        return pane?.jumpPrompt(1);
      case 'font-bigger':
        return fontSize(1);
      case 'font-smaller':
        return fontSize(-1);
      case 'font-reset':
        return fontSize('reset');
    }
  };
  useEffect(() => api.onMenu((a) => actions.current(a)), []);

  // ---- palette items ----
  const commandItems: PaletteItem[] = [
    { id: 'new-tab', label: 'New tab', hint: '⌘T', run: () => newTab() },
    { id: 'split-right', label: 'Split right', hint: '⌘D', run: () => split('row') },
    { id: 'split-down', label: 'Split down', hint: '⇧⌘D', run: () => split('column') },
    { id: 'inbox', label: 'Toggle inbox panel', hint: '⌘I', run: () => toggleSide('inbox') },
    { id: 'browser', label: 'Toggle browser panel', hint: '⌘B', run: () => toggleSide('browser') },
    { id: 'history', label: 'Search history', hint: '⌘R', run: openHistory },
    { id: 'find', label: 'Find in terminal', hint: '⌘F', run: () => setFindFor(activeTabObj?.active) },
    { id: 'clear', label: 'Clear terminal', hint: '⌘K', run: () => activePane?.term.clear() },
    { id: 'di-full', label: 'Dev Inbox: open the full inbox in a tab', run: () => runInTab(inboxCommand ?? 'dev-inbox') },
    { id: 'di-wizard', label: 'Dev Inbox: setup wizard', hint: 'GitLab, Jira, alerts', run: () => runInTab(`${inboxCommand ?? 'dev-inbox'} wizard`) },
    { id: 'di-doctor', label: 'Dev Inbox: doctor', run: () => runInTab(`${inboxCommand ?? 'dev-inbox'} doctor`) },
    { id: 'di-restart', label: 'Dev Inbox: restart the event stream', run: () => api.inboxRestart() },
    ...(['viper', 'daylight'] as ThemeName[]).map((th) => ({ id: `theme-${th}`, label: `Theme: ${th}`, hint: settings.theme === th ? 'current' : '', run: () => saveSettings({ theme: th }) })),
    { id: 'links', label: `Links open in: ${settings.links === 'browser' ? 'browser panel → switch to default browser' : 'default browser → switch to browser panel'}`, run: () => saveSettings({ links: settings.links === 'browser' ? 'external' : 'browser' }) },
    { id: 'option-meta', label: `Option as Meta: ${settings.macOptionIsMeta ? 'on → turn off' : 'off → turn on'}`, run: () => saveSettings({ macOptionIsMeta: !settings.macOptionIsMeta }) },
    { id: 'font-bigger', label: 'Bigger text', hint: '⌘=', run: () => fontSize(1) },
    { id: 'font-smaller', label: 'Smaller text', hint: '⌘-', run: () => fontSize(-1) },
    { id: 'settings', label: 'Open settings file', hint: '⌘,', run: () => api.openSettingsFile() },
    ...tabs.map((t, i) => ({ id: `go-${t.id}`, label: `Go to tab ${i + 1}: ${terminals.get(t.active)?.label() ?? ''}`, run: () => setActiveTab(i) })),
  ];
  const historyItems: PaletteItem[] = history.map((cmd, i) => ({
    id: `h${i}`,
    label: cmd,
    run: () => {
      if (activePane) {
        // Typed into the prompt without Enter: you can still edit or cancel it.
        api.ptyWrite(activePane.id, cmd);
        activePane.focus();
      }
    },
  }));

  // ---- smoke test (VIPERTERM_SMOKE): type a command, wait for its exit mark, report ----
  useEffect(() => {
    if (!api.smoke) return;
    const started = Date.now();
    let typed = false;
    const h = setInterval(() => {
      const p = terminals.all()[0];
      if (!p) return;
      if (!typed && p.prompts.length) {
        typed = true;
        api.ptyWrite(p.id, 'echo vt-smoke-$((40+2))\r');
        setSide('inbox');
      }
      const lines: string[] = [];
      const buf = p.term.buffer.active;
      for (let i = 0; i < buf.length; i++) lines.push(buf.getLine(i)?.translateToString(true) ?? '');
      const text = lines.join('\n');
      const inboxReady = !api.smokeInbox || inboxRef.current.cards.size > 0;
      const done = p.last?.exit !== undefined && text.includes('vt-smoke-42') && p.fg && inboxReady;
      if (done || Date.now() - started > 20000) {
        clearInterval(h);
        api.smokeResult({ ok: !!done, integration: p.integration, prompts: p.prompts.length, last: p.last && { text: p.last.text, exit: p.last.exit }, cwd: p.cwd, fg: p.fg, label: p.label(), sawOutput: text.includes('vt-smoke-42'), error: p.error, inbox: { cards: inboxRef.current.cards.size, sessions: inboxRef.current.sessions.size }, tail: text.trim().split('\n').slice(-6) });
      }
    }, 300);
    return () => clearInterval(h);
  }, [terminals]);

  const sideOpen = !!side;
  return (
    <div className={`app ${sideOpen ? 'with-side' : ''}`}>
      <div className="titlebar">
        <div className="tabs">
          {tabs.map((t, i) => {
            const panes = paneIds(t.layout).map((id) => terminals.get(id)).filter(Boolean) as TermPane[];
            const status = panes.map((p) => p.status()).sort((a, b) => STATUS_RANK.indexOf(a) - STATUS_RANK.indexOf(b))[0] ?? 'idle';
            const label = terminals.get(t.active)?.label() ?? 'shell';
            return (
              <div key={t.id} className={`tab ${i === activeTab ? 'active' : ''} ${status}`} onMouseDown={() => setActiveTab(i)} title={STATUS_TEXT[status] ? `${label} · ${STATUS_TEXT[status]}` : label}>
                <span className={`dot ${status}`} />
                <span className="tab-label">{label}</span>
                {panes.length > 1 && <span className="tab-count">{panes.length}</span>}
                <button
                  className="tab-close"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    if (panes.some((p) => p.busy()) && !window.confirm(`Close this tab? Something is still running.`)) return;
                    for (const id of paneIds(t.layout)) closePane(id, true);
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
          <button className="tab-new" onClick={() => newTab()} title="New tab (⌘T)">
            +
          </button>
        </div>
        <div className="title-actions">
          <button className={side === 'inbox' ? 'on' : ''} onClick={() => toggleSide('inbox')} title="Inbox (⌘I)">
            Inbox{nowCount ? <span className="badge">{nowCount}</span> : null}
          </button>
          <button className={side === 'browser' ? 'on' : ''} onClick={() => toggleSide('browser')} title="Browser (⌘B)">
            Browser
          </button>
          <button onClick={() => setPalette('commands')} title="Command palette (⇧⌘P)">
            ⌘
          </button>
        </div>
      </div>
      <div className="main">
        <div className="workspace">
          {tabs.map((t, i) => (
            <div key={t.id} className="tab-body" style={{ display: i === activeTab ? 'flex' : 'none' }}>
              <LayoutView
                node={t.layout}
                terminals={terminals}
                active={t.active}
                onFocus={(id) => {
                  if (id !== t.active) focusPane(id);
                  else terminals.get(id)?.seen();
                }}
                onRatio={(path, r) => setTabs((ts) => ts.map((x) => (x.id === t.id ? { ...x, layout: setRatio(x.layout, path, r) } : x)))}
                findFor={findFor}
                findBar={findFor && terminals.get(findFor) ? <FindBar pane={terminals.get(findFor)!} onClose={() => setFindFor(undefined)} /> : null}
              />
            </div>
          ))}
        </div>
        {side && (
          <SidePanel
            view={side}
            setView={setSide}
            width={sideWidth}
            setWidth={setSideWidth}
            onClose={() => setSide(undefined)}
            inbox={inbox}
            status={inboxStatus}
            inboxCommand={inboxCommand}
            runInTab={runInTab}
            openCard={openCard}
            focusSession={focusSession}
            browser={browser}
            browserCovered={!!palette}
          />
        )}
      </div>
      {palette === 'commands' && <Palette items={commandItems} placeholder="Type a command" onClose={() => setPalette(undefined)} />}
      {palette === 'history' && <Palette items={historyItems} placeholder="Search your shell history (Enter types it, you press Enter to run)" empty="No history found." onClose={() => setPalette(undefined)} />}
    </div>
  );
}
