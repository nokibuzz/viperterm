import { isPicture, parseFileUri } from '../shared/files.js';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { IMarker } from '@xterm/xterm';
import { guessComponent, isDeployCommand, linksFor, parseDeploy, type ResolvedLink } from '../shared/envs.js';
import { balance, dropZone, grid, line, mapPanes, neighbor, paneIds, paneRects, parentDir, placeBeside, prune, removePane, setRatio, splitPane, swapPanes } from '../shared/layout.js';
import { emptyTrail, popClosed, pushClosed, step, visit, type ClosedPane } from '../shared/panes.js';
import { agentMatchesTool, normalizeUrl } from '../shared/osc.js';
import { findTopic, TOPICS, type TopicId } from '../shared/quiz.js';
import { AGENT_LAUNCHERS, findAgent, skillInstallCommand, skillPackName } from '../shared/tabs.js';
import { bookmarkGroups, findBookmark, hostMatches } from '../shared/links.js';
import { effectiveEnvs, profileForFolder } from '../shared/profiles.js';
import { THEME_NAMES, type BrowserState, type InboxStatus, type LayoutNode, type MenuAction, type SavedSession, type Settings } from '../shared/types.js';
import { api } from './api.js';
import { BoardLines, boardRects, DropHint, followPointer, TileHead, tileStyle, type TileDrag } from './Board.js';
import { FindBar } from './FindBar.js';
import { FocusMode } from './FocusMode.js';
import { Celebrate, Vipi } from './Vipi.js';
import { afterCommand, countClick, pickLesson, VIPI_QUIET_MS, vipiEvent, vipiMood, type Celebration, type VipiState } from '../shared/vipi.js';
import { MatrixRain, Quiz, Snow, SnakeMini, TypeSprint } from './Fun.js';
import { runSmoke } from './smoke.js';
import { applyEvent, emptyInbox, needsYou, type InboxCard, type InboxSession, type InboxState } from './inbox.js';
import { LayoutView } from './LayoutView.js';
import { LoadWidget } from './LoadWidget.js';
import { PictureView } from './PictureView.js';
import { Palette, type PaletteItem } from './Palette.js';
import { SidePanel, type ActivityEntry, type SideView } from './SidePanel.js';
import snakeLogo from './assets/snake.png';
import { ViperEye } from './TabIcon.js';
import { STATUS_RANK, STATUS_TEXT, TabBar, type Tab } from './TabBar.js';
import { settingsRef, Terminals, type CommandRecord, type TermPane } from './terminals.js';
import { applyUiTheme } from './themes.js';
import { UpdateButton } from './UpdateButton.js';
import { WelcomeCard } from './Welcome.js';
import type { UpdateState } from '../shared/update.js';
import type { Welcome } from '../shared/welcome.js';

let seq = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** ⌘ on a Mac, Ctrl elsewhere. */
const withMod = (e: MouseEvent) => (api.platform === 'darwin' ? e.metaKey : e.ctrlKey);

export function App({ initialSettings }: { initialSettings: Settings }) {
  const [settings, setSettings] = useState(initialSettings);
  settingsRef.current = settings;
  const inboxEnabled = settings.devInbox.enabled;
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeTab, setActiveTab] = useState(0);
  const [side, setSide] = useState<SideView | undefined>(() => {
    const saved = localStorage.getItem('side') as SideView | null;
    return saved === 'inbox' && !inboxEnabled ? undefined : saved || undefined;
  });
  const [sideWidth, setSideWidth] = useState(() => Number(localStorage.getItem('sideWidth')) || 400);
  const [palette, setPalette] = useState<'commands' | 'history' | 'agents' | 'goto'>();
  const [history, setHistory] = useState<string[]>([]);
  const [findFor, setFindFor] = useState<string>();
  const [inbox, setInbox] = useState<InboxState>(emptyInbox);
  const inboxRef = useRef(inbox);
  inboxRef.current = inbox;
  const [inboxStatus, setInboxStatus] = useState<InboxStatus>({ state: 'off' });
  const [inboxCommand, setInboxCommand] = useState<string>();
  const [browser, setBrowser] = useState<BrowserState>({ url: '', title: '', loading: false, canGoBack: false, canGoForward: false });
  const [focused, setFocused] = useState(document.hasFocus());
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const markers = useRef(new Map<string, IMarker>());
  const [fx, setFx] = useState<{ snow?: boolean; matrix?: boolean }>({});
  const [game, setGame] = useState<'quiz' | 'snake' | 'sprint' | 'about'>();
  const [quizTopic, setQuizTopic] = useState<TopicId>();
  const [agents, setAgents] = useState<string[]>([]);
  const [skillsOffer, setSkillsOffer] = useState<string[]>();
  const [renaming, setRenaming] = useState<string>();
  const [skillsMissing, setSkillsMissing] = useState<string[]>();
  const [welcome, setWelcome] = useState<Welcome>();
  const [update, setUpdate] = useState<UpdateState>({ current: '', status: 'idle' });
  const [toast, setToast] = useState<string>();
  const [about, setAbout] = useState<{ version: string; arch: string; rosetta: boolean; electron: string }>();
  const [deployOffer, setDeployOffer] = useState<{ cmd: string; env?: string; component?: string; links: ResolvedLink[] }>();
  const [recentDirs, setRecentDirs] = useState<string[]>(() => JSON.parse(localStorage.getItem('recentDirs') ?? '[]') as string[]);
  const [, tick] = useState(0);
  const [vipi, setVipi] = useState<VipiState>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('vipi') ?? '{}') as Partial<VipiState>;
      const clickedAt = Number(v.clickedAt);
      const elapsed = Date.now() - clickedAt;
      return { fed: Number(v.fed) || 0, skin: Number(v.skin) || 0, clickedAt: elapsed >= 0 && elapsed < VIPI_QUIET_MS ? clickedAt : undefined };
    } catch {
      return { fed: 0, skin: 0 };
    }
  });
  const [picture, setPicture] = useState<string>();
  const closePicture = useCallback(() => setPicture(undefined), []);
  /** Tabs on one screen: a tree like a tab's splits, whose leaves are tab ids. Kept while it is switched off. */
  const [board, setBoard] = useState<LayoutNode>();
  const [boardOn, setBoardOn] = useState(false);
  const [drag, setDrag] = useState<TileDrag>();
  const workspace = useRef<HTMLDivElement>(null);
  const vipiClicks = useRef<{ count: number; at: number; restedAt?: number; lesson?: string }>({ count: 0, at: 0 });
  const [celebration, setCelebration] = useState<Celebration & { at: number }>();
  const tries = useRef<Record<string, number>>({});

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
  const vtRef = useRef<(id: string, args: string[]) => void>(() => {});
  const commandRef = useRef<(id: string, rec: CommandRecord) => void>(() => {});

  const terminals = useMemo(
    () =>
      new Terminals({
        isSeen: (id) => {
          const t = tabsRef.current[activeRef.current];
          return focusedRef.current && !!t && t.active === id;
        },
        openLink: (url, event) => {
          if (!withMod(event)) return;
          const file = parseFileUri(url);
          if (file && isPicture(file.path) && !event.shiftKey) setPicture(file.path);
          else if (file) api.openFile(file.path, { line: file.line, reveal: event.shiftKey });
          else if (/^(https?|mailto):/i.test(url)) openLinkRef.current(url, event.shiftKey);
        },
        openFile: ({ path, line, column }, event) => {
          if (!withMod(event)) return;
          if (isPicture(path) && !line && !event.shiftKey) setPicture(path);
          else api.openFile(path, { line, column, reveal: event.shiftKey });
        },
        onExit: (id) => closePaneRef.current(id, false),
        onVt: (id, args) => vtRef.current(id, args),
        onCommand: (id, rec) => commandRef.current(id, rec),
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
  // The screen with several tabs shows while one of its tabs is active; any other tab shows alone.
  const liveBoard = prune(board, (id) => tabs.some((t) => t.id === id));
  const shownBoard = boardOn && liveBoard?.type === 'split' && activeTabObj && paneIds(liveBoard).includes(activeTabObj.id) ? liveBoard : undefined;
  const boardRef = useRef(shownBoard);
  boardRef.current = shownBoard;

  const newTab = useCallback((opts: { cwd?: string; input?: string } = {}) => {
    const cwd = opts.cwd ?? (() => {
      const t = tabsRef.current[activeRef.current];
      return t ? terminals.get(t.active)?.cwd : undefined;
    })();
    const id = createPane({ ...opts, cwd });
    const tabId = newId('t');
    // With several tabs on the screen, a new one joins them.
    const shown = boardRef.current;
    if (shown) setBoard(addTile(shown, tabId, tabsRef.current[activeRef.current]?.id));
    setTabs((ts) => {
      const next = [...ts, { id: tabId, layout: { type: 'pane', id } as LayoutNode, active: id }];
      setActiveTab(next.length - 1);
      return next;
    });
  }, [createPane, terminals]);

  const focusPane = useCallback((id: string) => {
    const ts = tabsRef.current;
    const ti = ts.findIndex((t) => paneIds(t.layout).includes(id));
    if (ti < 0) return false;
    setActiveTab(ti);
    setTabs((cur) => cur.map((t, i) => (i === ti ? { ...t, active: id, zoomed: t.zoomed && t.zoomed !== id ? undefined : t.zoomed } : t)));
    const p = terminals.get(id);
    p?.seen();
    setTimeout(() => p?.focus(), 0);
    return true;
  }, [terminals]);

  const closed = useRef<ClosedPane[]>([]);
  const closePane = useCallback((id: string, kill: boolean, record = kill) => {
    setTabs((ts) => {
      const ti = ts.findIndex((t) => paneIds(t.layout).includes(id));
      if (ti < 0) return ts;
      const t = ts[ti];
      const layout = removePane(t.layout, id);
      if (record) {
        const cwd = terminals.get(id)?.cwd;
        closed.current = pushClosed(closed.current, layout ? { cwd, tabId: t.id, dir: parentDir(t.layout, id), at: Date.now() } : { cwd, tabName: t.name, tabIndex: ti, at: Date.now() });
      }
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
      return ts.map((x, i) => (i === ti ? { ...x, layout, active: ids.includes(x.active) ? x.active : ids[0], zoomed: x.zoomed === id ? undefined : x.zoomed } : x));
    });
  }, [terminals, findFor]);
  closePaneRef.current = closePane;

  const split = useCallback((dir: 'row' | 'column') => {
    const t = tabsRef.current[activeRef.current];
    if (!t) return;
    const cwd = terminals.get(t.active)?.cwd;
    const id = createPane({ cwd });
    setTabs((ts) => ts.map((x, i) => (i === activeRef.current ? { ...x, layout: splitPane(x.layout, x.active, dir, id, cwd), active: id, zoomed: undefined } : x)));
  }, [createPane, terminals]);

  /** Close a whole tab: one entry to reopen, not one per pane. */
  const closeTab = (ti: number) => {
    const t = tabsRef.current[ti];
    if (!t) return;
    const ids = paneIds(t.layout);
    closed.current = pushClosed(closed.current, { cwd: terminals.get(t.active)?.cwd, tabName: t.name, tabIndex: ti, at: Date.now() });
    for (const id of ids) closePane(id, true, false);
  };

  /** ⇧⌘T: the last pane or tab you closed (within five minutes) opens again in its folder. */
  const reopenClosed = () => {
    const { entry, rest } = popClosed(closed.current, Date.now());
    closed.current = rest;
    if (!entry) return flash('Nothing to reopen: panes closed in the last five minutes come back with ⇧⌘T');
    const ti = entry.tabId ? tabsRef.current.findIndex((t) => t.id === entry.tabId) : -1;
    if (ti >= 0) {
      const id = createPane({ cwd: entry.cwd });
      setActiveTab(ti);
      setTabs((ts) => ts.map((x, i) => (i === ti ? { ...x, layout: splitPane(x.layout, x.active, entry.dir ?? 'row', id, entry.cwd), active: id, zoomed: undefined } : x)));
      return;
    }
    const id = createPane({ cwd: entry.cwd });
    setTabs((ts) => {
      const at = Math.min(entry.tabIndex ?? ts.length, ts.length);
      const next = [...ts.slice(0, at), { id: newId('t'), layout: { type: 'pane', id } as LayoutNode, active: id, name: entry.tabName }, ...ts.slice(at)];
      setActiveTab(at);
      return next;
    });
  };

  /** ⇧⌘↩: the active pane fills the tab, or the split comes back. */
  const toggleZoom = () => {
    const t = tabsRef.current[activeRef.current];
    if (!t) return;
    if (!t.zoomed && paneIds(t.layout).length < 2) return flash('Zoom works when the tab is split (⌘D)');
    setTabs((ts) => ts.map((x, i) => (i === activeRef.current ? { ...x, zoomed: x.zoomed ? undefined : x.active } : x)));
  };

  const balanceSplits = () => setTabs((ts) => ts.map((x, i) => (i === activeRef.current ? { ...x, layout: balance(x.layout) } : x)));

  // ---- several tabs on one screen ----
  const showTab = (id: string) => {
    const i = tabsRef.current.findIndex((t) => t.id === id);
    if (i >= 0) setActiveTab(i);
  };
  /** Halves `target`, or the largest tile, along its longer side. */
  function addTile(node: LayoutNode, id: string, target?: string): LayoutNode {
    const area = workspace.current?.getBoundingClientRect() ?? { width: 16, height: 10 };
    const rects = paneRects(node);
    const at = target && rects.has(target) ? target : [...rects].reduce((a, b) => (b[1].w * b[1].h > a[1].w * a[1].h + 1e-9 ? b : a))[0];
    const r = rects.get(at)!;
    // Terminal text is about twice as tall as it is wide.
    return placeBeside(node, id, at, r.w * area.width > r.h * area.height * 1.3 ? 'right' : 'bottom');
  }
  const arrange = (make: (ids: string[]) => LayoutNode | undefined) => {
    if (tabsRef.current.length < 2) return flash('Open a second tab first (⌘T)');
    setBoard(make(tabsRef.current.map((t) => t.id)));
    setBoardOn(true);
  };
  /** ⌥⌘G: every tab on one screen, in your arrangement if you made one; again: one tab at a time. */
  const toggleBoard = () => {
    if (boardRef.current) return setBoardOn(false);
    const ids = tabsRef.current.map((t) => t.id);
    const kept = prune(board, (id) => ids.includes(id));
    if (!kept || kept.type === 'pane') return arrange(grid);
    arrange(() => ids.filter((id) => !paneIds(kept).includes(id)).reduce<LayoutNode>((n, id) => addTile(n, id), kept));
  };
  const showAlone = (id: string) => {
    showTab(id);
    setBoardOn(false);
  };
  const removeTile = (id: string) => {
    const shown = boardRef.current;
    const rest = shown && removePane(shown, id);
    if (!rest) return;
    const ids = paneIds(rest);
    if (tabsRef.current[activeRef.current]?.id === id) showTab(ids[0]);
    setBoard(rest);
  };
  /** Drag a tile by its title, or a tab from the list, to a side of a tile (or to the middle: they swap). */
  const grabTab = (id: string, e: React.PointerEvent, fromList: boolean) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, input')) return;
    const from = { x: e.clientX, y: e.clientY };
    const before = tabsRef.current[activeRef.current]?.id;
    const t = tabsRef.current.find((x) => x.id === id);
    const label = (t && terminals.get(t.active)?.describe(t.name).title) ?? 'tab';
    let now: TileDrag | undefined;
    followPointer((ev) => {
      if (!now) {
        if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 6) return;
        // The press already showed the dragged tab: bring back what was on the screen, to drop it beside that.
        if (fromList && !boardRef.current) {
          const i = tabsRef.current.findIndex((x) => x.id === id);
          const other = before !== id ? before : (tabsRef.current[i - 1] ?? tabsRef.current[i + 1])?.id;
          if (other) showTab(other);
        } else if (fromList && before) showTab(before);
      }
      const area = workspace.current!.getBoundingClientRect();
      const x = (ev.clientX - area.left) / area.width;
      const y = (ev.clientY - area.top) / area.height;
      const over = [...boardRects(boardRef.current, tabsRef.current[activeRef.current]?.id)].find(([, r]) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
      now = { id, label, x: ev.clientX, y: ev.clientY };
      if (over && over[0] !== id) {
        const [target, r] = over;
        now.target = target;
        now.zone = dropZone((x - r.x) / r.w, (y - r.y) / r.h, !!boardRef.current && paneIds(boardRef.current).includes(id));
      }
      setDrag(now);
    }, (dropped) => {
      setDrag(undefined);
      if (!now) return;
      if (dropped && now.target && now.zone) {
        const base: LayoutNode = boardRef.current ?? { type: 'pane', id: now.target };
        setBoard(now.zone === 'swap' ? swapPanes(base, id, now.target) : placeBeside(base, id, now.target, now.zone));
        setBoardOn(true);
      }
      showTab(id);
    });
  };

  const moveTab = (dir: -1 | 1) => {
    const from = activeRef.current;
    const to = from + dir;
    if (to < 0 || to >= tabsRef.current.length) return;
    setTabs((ts) => {
      const next = [...ts];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
    setActiveTab(to);
  };

  const runInTab = useCallback((command: string) => newTab({ input: command }), [newTab]);

  // ---- coding agents and skill packs ----
  const startAgent = useCallback((bin: string, cwd?: string) => newTab({ cwd, input: bin }), [newTab]);
  const installSkills = useCallback((packs: string[]) => {
    const cmd = skillInstallCommand(packs);
    if (cmd) runInTab(cmd);
    setSkillsOffer(undefined);
  }, [runInTab]);
  /** Bookmarks open in the browser panel, or your default browser with Shift. */
  const openBookmark = useCallback((url: string, external: boolean) => {
    if (external) return api.openExternal(url);
    setSide('browser');
    api.browserNavigate(url);
  }, []);
  const flash = (text: string, ms = 1800) => {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? undefined : t)), ms);
  };
  useEffect(() => {
    const onToast = (e: Event) => flash(String((e as CustomEvent).detail));
    window.addEventListener('vt-toast', onToast);
    return () => window.removeEventListener('vt-toast', onToast);
  }, []);
  /** ⌘J: the next pane that needs you (red first, then agents waiting for you, then failed commands). */
  const nextAttention = useCallback(() => {
    const rank = (p: TermPane) => ({ attention: 0, 'your-turn': 1, failed: 2 } as Record<string, number>)[p.status()] ?? 9;
    const panes = tabsRef.current.flatMap((t) => paneIds(t.layout)).map((id) => terminals.get(id)).filter((p): p is TermPane => !!p && rank(p) < 9);
    if (!panes.length) return flash('Nothing needs you.');
    const best = Math.min(...panes.map(rank));
    const tier = panes.filter((p) => rank(p) === best);
    const cur = tabsRef.current[activeRef.current]?.active;
    focusPane(tier[(tier.findIndex((p) => p.id === cur) + 1) % tier.length].id);
  }, [terminals, focusPane]);
  const copyOutput = (p?: TermPane) => {
    const text = p?.lastCommandOutput();
    if (!text) return flash('No finished command output to copy.');
    void navigator.clipboard.writeText(text);
    flash(`Copied ${text.split('\n').length} lines of output`);
  };
  const openQuiz = (topic?: TopicId) => {
    setQuizTopic(topic);
    setGame('quiz');
  };

  // ---- links, inbox cards, sessions ----
  /** Hosts whose company sign-in works only in a real browser (settings + the active team profile). */
  const externalHostsRef = useRef<string[]>([]);
  const outside = (url: string) => {
    if (!hostMatches(url, externalHostsRef.current)) return false;
    api.openExternal(url);
    const app = settingsRef.current?.browser.app;
    flash(`Opened in ${app || 'your default browser'}: ${new URL(url).host} is set to open outside ViperTerm`);
    return true;
  };
  const openLink = useCallback((url: string, other: boolean) => {
    const target = settingsRef.current!.links;
    const useBrowser = other ? target !== 'browser' : target === 'browser';
    if (useBrowser && /^https?:\/\//i.test(url) && !outside(url)) {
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

  // ---- environment links ----
  // A team profile whose "folders" match this tab's folder wins; else the one you picked; else your own.
  const activeProfile = profileForFolder(settings.profiles, activePane?.cwd) ?? settings.profiles.find((x) => x.id === settings.activeProfile);
  const envs = effectiveEnvs(settings.environments, activeProfile);
  // Every imported profile's company hosts (same rule as the main process), not only the active one's.
  externalHostsRef.current = [...settings.browser.external, ...settings.profiles.flatMap((p) => p.browser?.external ?? [])];
  const teamLinks = activeProfile?.links ?? [];
  const guessFor = (p?: TermPane) => guessComponent(envs, [p?.git.root, p?.cwd]);
  const openEnvLink = useCallback((l: ResolvedLink, where?: 'panel' | 'external') => {
    localStorage.setItem('env', l.env);
    const target = where ?? l.open ?? (settings.links === 'external' ? 'external' : 'panel');
    if (target === 'external') return api.openExternal(l.url);
    if (outside(l.url)) return;
    setSide('browser');
    api.browserNavigate(l.url);
  }, [settings.links]);
  /** A page in the default browser of this Mac. No url: the page in the browser panel (after a sign-in, the page you asked for). */
  const openInDefaultBrowser = (url?: string) => {
    if (url) {
      api.openExternal(url);
      return flash(`Opened in your default browser: ${url}`);
    }
    if (!browser.url) return flash('No page in the browser panel. Try: vt ext <url>');
    api.browserOpenExternal();
    flash('Opened in your default browser');
  };
  const insertEnvExample = () =>
    saveSettings({
      environments: {
        ...envs,
        list: [{ name: 'dev' }, { name: 'staging' }, { name: 'prod' }],
        components: [{ name: 'payments-api' }, { name: 'web-app' }],
        links: [
          { name: 'Argo CD', url: 'https://argocd.example.com/applications/{component}-{env}' },
          { name: 'Logs', url: 'https://grafana.example.com/explore?var-app={component}&var-env={env}' },
          { name: 'App', url: 'https://{component}.{env}.example.com/health' },
        ],
      },
    });

  /** Text shown in a pane, not sent to the shell. */
  const say = (id: string, text: string, bad = false) => terminals.get(id)?.term.write(`\r\n\x1b[${bad ? '31' : '32'}m${text}\x1b[0m\r\n`);

  // ---- the `viperterm` / `vt` shell command ----
  vtRef.current = (id, args) => {
    const [cmd, ...rest] = args;
    const pane = terminals.get(id);
    switch (cmd) {
      case 'open': {
        if (!rest[0]) return say(id, 'usage: vt open <url>', true);
        const url = /^https?:\/\//i.test(rest[0]) ? rest[0] : normalizeUrl(rest[0]);
        setSide('browser');
        return api.browserNavigate(url);
      }
      case 'env': {
        const [envName, comp, linkName] = rest;
        if (!envName) return say(id, `usage: vt env <env> [component] [link] · environments: ${envs.list.map((e) => e.name).join(', ') || 'none (add them in settings)'}`, true);
        const component = comp ?? guessFor(pane);
        const links = linksFor(envs, envName, component);
        const pick = linkName ? links.find((l) => l.name.toLowerCase() === linkName.toLowerCase()) : links[0];
        if (!pick) return say(id, `viperterm: no link for ${envName}${component ? ` · ${component}` : ''}${linkName ? ` · ${linkName}` : ''}. Check "environments" in settings.`, true);
        say(id, `→ ${pick.name}: ${pick.url}`);
        return openEnvLink(pick);
      }
      case 'show': {
        if (!rest[0]) return say(id, 'usage: vt show <picture>', true);
        if (!isPicture(rest[0])) return say(id, `viperterm: not a picture: ${rest[0]}`, true);
        return void api.findFiles(pane?.cwd, [rest[0]]).then(([file]) => (file ? setPicture(file) : say(id, `viperterm: no such file: ${rest[0]}`, true)));
      }
      case 'notify':
        return api.notify('ViperTerm', rest.join(' ') || 'Done', id);
      case 'snow':
      case 'matrix':
        return setFx((f) => ({ ...f, [cmd]: !f[cmd] }));
      case 'quiz': {
        const topic = findTopic(rest[0]);
        if (rest[0] && !topic) return say(id, `viperterm: no quiz topic "${rest[0]}". Topics: ${TOPICS.map((t) => t.aliases[0] ?? t.id).join(', ')}`, true);
        return openQuiz(topic);
      }
      case 'agent': {
        if (!rest[0]) return setPalette('agents');
        const a = findAgent(rest[0]);
        if (!a) return say(id, `viperterm: unknown agent "${rest[0]}". Try: ${AGENT_LAUNCHERS.map((x) => x.bin).join(', ')}`, true);
        return startAgent(a.bin, pane?.cwd);
      }
      case 'link': {
        const b = rest.length ? findBookmark({ ...settings.bookmarks, links: [...settings.bookmarks.links, ...teamLinks] }, rest.join(' ')) : undefined;
        if (!b) {
          setSide('links');
          return rest.length ? say(id, `viperterm: no link matches "${rest.join(' ')}". The Links panel lists them.`, true) : undefined;
        }
        say(id, `→ ${b.name}: ${b.url}`);
        return openBookmark(b.url, false);
      }
      case 'ext':
      case 'external': {
        const url = rest[0] ? (/^(https?|mailto):/i.test(rest[0]) ? rest[0] : normalizeUrl(rest[0])) : undefined;
        if (rest[0] && !/^(https?|mailto):/i.test(url ?? '')) return say(id, `viperterm: not a web address: ${rest[0]}`, true);
        openInDefaultBrowser(url);
        return say(id, url ? `opened in your default browser: ${url}` : browser.url ? 'opened the browser panel page in your default browser' : 'usage: vt ext <url>', !url && !browser.url);
      }
      case 'guide':
        return setSide('guide');
      case 'skills':
        if (!settings.skillPacks.length) return say(id, 'viperterm: no skill packs in settings ("skillPacks").', true);
        return installSkills(settings.skillPacks);
      case 'snake':
      case 'sprint':
        return setGame(cmd);
      case 'pet': {
        const v = settings.vipi;
        if (rest[0] === 'name') {
          const name = rest.slice(1).join(' ').trim();
          if (!name) return say(id, 'usage: vt pet name <name>', true);
          saveSettings({ vipi: { ...v, name, enabled: true } });
          return say(id, `Your viper is called ${name.slice(0, 20)} now.`);
        }
        if (rest[0] === 'party') return setCelebration({ command: 'vt pet party', attempts: 1, at: Date.now() });
        if (rest[0] === 'celebrate') {
          saveSettings({ vipi: { ...v, celebrate: !v.celebrate } });
          return say(id, `Celebrations ${v.celebrate ? 'off' : 'on'}.`);
        }
        if (rest[0] && rest[0] !== 'on' && rest[0] !== 'off') return say(id, 'usage: vt pet [on|off] · vt pet name <name> · vt pet celebrate · vt pet party · vt feed', true);
        const on = rest[0] ? rest[0] === 'on' : !v.enabled;
        saveSettings({ vipi: { ...v, enabled: on } });
        return say(id, on ? `${v.name} is back on the status line. It eats passing commands and hisses at failing ones.` : `${v.name} is asleep in its basket. vt pet brings it back.`);
      }
      case 'feed':
        // A treat, not a meal: Vipi grows only from commands that pass.
        if (!settings.vipi.enabled) saveSettings({ vipi: { ...settings.vipi, enabled: true } });
        return setVipi((v) => ({ ...v, lastEvent: 'eat', lastEventAt: Date.now() }));
      default:
        return say(id, `viperterm: unknown command "${cmd ?? ''}". Try: vt help`, true);
    }
  };

  // ---- finished commands: activity list and deploy links ----
  commandRef.current = (id, rec) => {
    const key = `${id}-${rec.start}`;
    const pane = terminals.get(id);
    // Vipi eats a passing command, hisses at a failing one and sheds its skin after a deploy.
    if (rec.text && rec.exit !== 130) {
      const passed = rec.exit === undefined || rec.exit === 0;
      setVipi((v) => vipiEvent(v, passed ? (envs.links.length && isDeployCommand(envs, rec.text ?? '') ? 'deploy' : 'pass') : 'fail', Date.now()));
    }
    const seconds = ((rec.end ?? Date.now()) - rec.start) / 1000;
    const after = afterCommand(tries.current, { text: rec.text, exit: rec.exit, seconds }, settingsRef.current?.vipi.celebrateAfterSeconds ?? 60);
    tries.current = after.tries;
    if (after.celebrate && settingsRef.current?.vipi.celebrate) {
      setCelebration({ ...after.celebrate, at: Date.now() });
      if (!focusedRef.current) api.notify('ViperTerm', `Green after ${after.celebrate.attempts} tries: ${after.celebrate.command}`, id);
    }
    if (rec.marker) markers.current.set(key, rec.marker);
    setActivity((a) => [{ key, paneId: id, text: rec.text, cwd: pane?.cwd, start: rec.start, end: rec.end ?? Date.now(), exit: rec.exit }, ...a].slice(0, 500));
    const text = rec.text ?? '';
    const ok = rec.exit === undefined || rec.exit === 0;
    if (!ok || !text || envs.afterDeploy === 'off' || !envs.links.length || !isDeployCommand(envs, text)) return;
    const named = parseDeploy(envs, text);
    const env = named.env ?? localStorage.getItem('env') ?? undefined;
    const component = named.component ?? guessFor(pane);
    const links = env ? linksFor(envs, env, component) : [];
    if (envs.afterDeploy === 'open' && links[0]) return openEnvLink(links[0]);
    setDeployOffer({ cmd: text, env, component, links });
  };

  const showCommand = (e: ActivityEntry) => {
    if (!focusPane(e.paneId)) return;
    const m = markers.current.get(e.key);
    if (m && !m.isDisposed) terminals.get(e.paneId)?.term.scrollToLine(m.line);
  };

  // ---- settings ----
  const saveSettings = useCallback((patch: Partial<Settings>) => void api.saveSettings(patch), []);
  useEffect(() => api.onSettings((s) => {
    setSettings(s);
    if (!s.devInbox.enabled) setSide((v) => v === 'inbox' ? undefined : v);
  }), []);
  useEffect(() => {
    applyUiTheme(settings.theme, settings.backgroundArt);
    document.documentElement.dataset.motion = settings.fullAnimations ? 'full' : 'light';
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
          return { id: newId('t'), layout, active: (st.active && ids.get(st.active)) || all[0], name: st.title };
        });
        setTabs(restored);
        // Saved with the tabs' places instead of their ids, which are new on every start.
        if (saved.board) setBoard(prune(mapPanes(saved.board, (p) => ({ type: 'pane', id: restored[Number(p.id)]?.id ?? '' })), Boolean));
        setBoardOn(!!saved.boardOn);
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
        tabs: tabs.map((t) => ({ title: t.name, active: t.active, layout: mapPanes(t.layout, (p) => ({ type: 'pane', id: p.id, cwd: terminals.get(p.id)?.cwd })) })),
        board: liveBoard && mapPanes(liveBoard, (p) => ({ type: 'pane', id: String(tabs.findIndex((t) => t.id === p.id)) })),
        boardOn,
      };
      api.saveSession(s);
    }, 600);
    return () => clearTimeout(handle);
  }, [tabs, activeTab, board, boardOn, terminals, terminals.version]);

  // ---- back and forward between the panes you used (⌥⌘[ and ⌥⌘]) ----
  const trail = useRef(emptyTrail());
  const activeId = activeTabObj?.active;
  useEffect(() => {
    if (activeId) trail.current = visit(trail.current, activeId);
  }, [activeId]);
  const goTrail = (dir: -1 | 1) => {
    const r = step(trail.current, dir, (id) => !!terminals.get(id));
    trail.current = r.trail;
    if (r.id) focusPane(r.id);
  };

  // ---- focus the active pane, clear its badges ----
  useEffect(() => {
    if (!activePane || palette || findFor || game || renaming || welcome || picture) return;
    activePane.seen();
    const h = setTimeout(() => activePane.focus(), 0);
    return () => clearTimeout(h);
  }, [activePane, palette, findFor, side, game, renaming, welcome, picture]);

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
    const h = setInterval(() => {
      for (const p of terminals.all()) p.checkTurn();
      tick((n) => n + 1);
    }, 1000);
    return () => clearInterval(h);
  }, []);

  // Folders you worked in, newest first, for "Open folder" in the palette.
  useEffect(() => {
    const cwds = terminals.all().map((p) => p.cwd).filter((c): c is string => !!c && c !== api.home);
    if (!cwds.length) return;
    setRecentDirs((cur) => {
      const next = [...new Set([...cwds, ...cur])].slice(0, 20);
      if (next.join('\n') === cur.join('\n')) return cur;
      localStorage.setItem('recentDirs', JSON.stringify(next));
      return next;
    });
  }, [terminals, terminals.version]);

  useEffect(() => localStorage.setItem('side', side ?? ''), [side]);
  useEffect(() => localStorage.setItem('vipi', JSON.stringify({ fed: vipi.fed, skin: vipi.skin, clickedAt: vipi.clickedAt })), [vipi.fed, vipi.skin, vipi.clickedAt]);

  // Which agents you have, and whether the skill packs (Speedx) are installed yet.
  useEffect(() => {
    void api.agentsInstalled().then(setAgents);
  }, []);
  useEffect(() => {
    void api.skillsMissing(settings.skillPacks).then(setSkillsMissing);
  }, [settings.skillPacks, side]);
  // First install: the tour. First start of a new version: only its news.
  useEffect(() => {
    if (api.smokeDemo) return;
    void api.welcome().then((w) => w && setWelcome(w));
  }, []);
  const closeWelcome = useCallback(() => {
    api.welcomeSeen();
    setWelcome(undefined);
  }, []);
  useEffect(() => {
    void api.updateState().then(setUpdate);
    return api.onUpdate(setUpdate);
  }, []);
  /** The update button: check, then download, then restart. */
  const updateStep = async () => {
    if (update.status === 'ready') {
      const running = terminals.all().filter((p) => p.busy()).map((p) => p.label());
      const stops = running.length ? `This stops: ${running.join(', ')}.` : 'Anything still running in other windows stops.';
      if (window.confirm(`Restart ViperTerm to use ${update.latest}?\n\n${stops} Your tabs and folders come back.`)) api.updateInstall();
      return;
    }
    const s = await (update.status === 'available' ? api.updateDownload() : api.updateCheck());
    if (s.status === 'latest') flash(`ViperTerm ${s.current} is the latest version`);
    if (s.status === 'error') flash(s.error ?? 'Update failed', 6000);
  };
  useEffect(() => {
    if (!settings.skillPacks.length || localStorage.getItem('skills-offer') === 'never' || sessionStorage.getItem('skills-offer')) return;
    void api.skillsMissing(settings.skillPacks).then((missing) => setSkillsOffer(missing.length ? missing : undefined));
  }, [settings.skillPacks]);
  // The deploy offer goes away by itself after two minutes.
  useEffect(() => {
    if (!deployOffer) return;
    const h = setTimeout(() => setDeployOffer(undefined), 120_000);
    return () => clearTimeout(h);
  }, [deployOffer]);
  useEffect(() => localStorage.setItem('sideWidth', String(sideWidth)), [sideWidth]);

  // ---- Dev Inbox ----
  useEffect(() => {
    if (!inboxEnabled) {
      setInbox(emptyInbox());
      setInboxStatus({ state: 'off' });
      setInboxCommand(undefined);
      return;
    }
    let active = true;
    const refreshCommand = () => api.inboxCommand().then((cmd) => {
      if (active) setInboxCommand(cmd);
    });
    void api.inboxStatus().then((status) => {
      if (active) setInboxStatus(status);
    });
    void refreshCommand();
    void api.inboxLog().then((log) => {
      if (active) setInbox(log.reduce(applyEvent, emptyInbox()));
    });
    const a = api.onInboxEvent((e) => setInbox((s) => applyEvent(s, e)));
    const b = api.onInboxStatus((s) => {
      setInboxStatus(s);
      if (s.state === 'starting' || s.state === 'off') setInbox(emptyInbox());
      void refreshCommand();
    });
    return () => {
      active = false;
      a();
      b();
    };
  }, [inboxEnabled]);
  useEffect(() => api.onBrowserState(setBrowser), []);
  useEffect(() => api.onFocusPane((id) => focusPane(id)), [focusPane]);

  const attentionCount = terminals.all().filter((p) => p.status() === 'attention').length;
  const yourTurnCount = terminals.all().filter((p) => p.status() === 'your-turn').length;
  const nowCount = inboxEnabled ? needsYou(inbox) : 0;
  useEffect(() => api.setBadge(attentionCount + nowCount), [attentionCount, nowCount]);

  // ---- menu actions ----
  const fontSize = (delta: number | 'reset') => saveSettings({ fontSize: delta === 'reset' ? 13 : Math.min(32, Math.max(8, settings.fontSize + delta)) });
  const toggleSide = (v: SideView) => setSide((s) => (s === v ? undefined : v));
  const toggleTabBar = () => saveSettings({ tabBar: settings.tabBar === 'side' ? 'top' : 'side' });
  const renameTab = () => setRenaming(tabsRef.current[activeRef.current]?.id);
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
      case 'new-agent':
        return setPalette('agents');
      case 'toggle-links':
        return toggleSide('links');
      case 'toggle-guide':
        return toggleSide('guide');
      case 'next-attention':
        return nextAttention();
      case 'external-page':
        return openInDefaultBrowser();
      case 'copy-output':
        return copyOutput(pane);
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
        const dir = a.slice(6) as 'left';
        const n = neighbor(t.layout, t.active, dir);
        if (n) return void focusPane(n);
        const tile = boardRef.current && neighbor(boardRef.current, t.id, dir);
        if (tile) showTab(tile);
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
        if (inboxEnabled) toggleSide('inbox');
        return;
      case 'toggle-browser':
        return toggleSide('browser');
      case 'toggle-activity':
        return toggleSide('activity');
      case 'toggle-envs':
        return toggleSide('envs');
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
      case 'reopen-closed':
        return reopenClosed();
      case 'zoom-pane':
        return toggleZoom();
      case 'balance-splits':
        return balanceSplits();
      case 'move-tab-left':
        return moveTab(-1);
      case 'move-tab-right':
        return moveTab(1);
      case 'rename-tab':
        return renameTab();
      case 'check-updates':
        return void updateStep();
      case 'toggle-tab-bar':
        return toggleTabBar();
      case 'toggle-board':
        return toggleBoard();
      case 'pane-back':
        return goTrail(-1);
      case 'pane-forward':
        return goTrail(1);
      case 'go-to':
        return setPalette((p) => (p === 'goto' ? undefined : 'goto'));
    }
  };
  useEffect(() => api.onMenu((a) => actions.current(a)), []);

  // ---- palette items ----
  function agentItems(): PaletteItem[] {
    const here = activePane?.cwd;
    const where = here ? ` in ${here.replace(api.home, '~')}` : '';
    const found = AGENT_LAUNCHERS.filter((a) => agents.includes(a.bin));
    return found.map((a) => ({ id: `agent-${a.bin}`, label: `New agent tab: ${a.name}`, hint: `${a.bin}${where}`, run: () => startAgent(a.bin, here) }));
  }
  /** Typed text that looks like a web address: offer to open it in the browser panel. */
  const urlItems = (q: string): PaletteItem[] =>
    /^\S+\.\S+$/.test(q.trim()) || /^https?:\/\//i.test(q.trim())
      ? [{ id: 'open-url', label: `Open in browser panel: ${q.trim()}`, hint: 'web page', run: () => { setSide('browser'); api.browserNavigate(normalizeUrl(q)); } }]
      : [];
  const commandItems: PaletteItem[] = [
    { id: 'new-tab', label: 'New tab', hint: '⌘T', run: () => newTab() },
    { id: 'board', label: shownBoard ? 'One tab at a time' : 'All tabs on one screen', hint: '⌥⌘G', run: toggleBoard },
    { id: 'board-grid', label: 'Arrange all tabs: grid', hint: 'tabs on one screen', run: () => arrange(grid) },
    { id: 'board-columns', label: 'Arrange all tabs: side by side', hint: 'tabs on one screen', run: () => arrange((ids) => line(ids, 'row')) },
    { id: 'board-rows', label: 'Arrange all tabs: one below another', hint: 'tabs on one screen', run: () => arrange((ids) => line(ids, 'column')) },
    { id: 'split-right', label: 'Split right', hint: '⌘D', run: () => split('row') },
    { id: 'split-down', label: 'Split down', hint: '⇧⌘D', run: () => split('column') },
    ...(inboxEnabled ? [{ id: 'inbox', label: 'Toggle inbox panel', hint: '⌘I', run: () => toggleSide('inbox') }] : []),
    { id: 'browser', label: 'Toggle browser panel', hint: '⌘B', run: () => toggleSide('browser') },
    { id: 'activity', label: 'Toggle activity (every command, every tab)', hint: '⇧⌘A', run: () => toggleSide('activity') },
    { id: 'envs', label: 'Toggle environment links', hint: '⌘E', run: () => toggleSide('envs') },
    { id: 'history', label: 'Search history', hint: '⌘R', run: openHistory },
    { id: 'find', label: 'Find in terminal', hint: '⌘F', run: () => setFindFor(activeTabObj?.active) },
    { id: 'clear', label: 'Clear terminal', hint: '⌘K', run: () => activePane?.term.clear() },
    { id: 'go-to', label: `Go to anything: tabs, panes, agents, ${inboxEnabled ? 'inbox, ' : ''}folders`, hint: '⌘P', run: () => setPalette('goto') },
    { id: 'reopen-closed', label: 'Reopen the last closed pane or tab', hint: '⇧⌘T', run: reopenClosed },
    { id: 'zoom-pane', label: `${activeTabObj?.zoomed ? 'Unzoom: show the split again' : 'Zoom pane: fill the tab with this pane'}`, hint: '⇧⌘↩', run: toggleZoom },
    { id: 'balance-splits', label: 'Balance splits: equal sizes', hint: '⌃⌘=', run: balanceSplits },
    { id: 'pane-back', label: 'Back to the pane you used before', hint: '⌥⌘[', run: () => goTrail(-1) },
    { id: 'pane-forward', label: 'Forward to the next pane you used', hint: '⌥⌘]', run: () => goTrail(1) },
    { id: 'move-tab-left', label: 'Move tab left', hint: '⌥⇧⌘←', run: () => moveTab(-1) },
    { id: 'move-tab-right', label: 'Move tab right', hint: '⌥⇧⌘→', run: () => moveTab(1) },
    { id: 'rename-tab', label: 'Rename tab', hint: '⇧⌘R', run: renameTab },
    { id: 'tab-bar', label: `Tabs: ${settings.tabBar === 'side' ? 'on the side → move to the top' : 'on the top → move to the side'}`, hint: '⇧⌘B', run: toggleTabBar },
    { id: 'update', label: update.status === 'available' ? `Update to ViperTerm ${update.latest}` : update.status === 'ready' ? `Restart to use ViperTerm ${update.latest}` : 'Check for updates', run: () => void updateStep() },
    { id: 'auto-update', label: `Check for updates automatically: ${settings.checkUpdates ? 'on → turn off' : 'off → turn on'}`, run: () => saveSettings({ checkUpdates: !settings.checkUpdates }) },
    { id: 'tour', label: 'Welcome tour', run: () => setWelcome({ kind: 'tour' }) },
    { id: 'news', label: 'What’s new in ViperTerm', run: () => setWelcome({ kind: 'news', from: '0.0.0' }) },
    { id: 'di-toggle', label: inboxEnabled ? 'Disable Dev Inbox' : 'Enable Dev Inbox', run: () => saveSettings({ devInbox: { enabled: !inboxEnabled } }) },
    ...(inboxEnabled ? [
      { id: 'di-full', label: 'Dev Inbox: open the full inbox in a tab', run: () => runInTab(inboxCommand ?? 'dev-inbox') },
      { id: 'di-wizard', label: 'Dev Inbox: setup wizard', hint: 'GitLab, Jira, alerts', run: () => runInTab(`${inboxCommand ?? 'dev-inbox'} wizard`) },
      { id: 'di-doctor', label: 'Dev Inbox: doctor', run: () => runInTab(`${inboxCommand ?? 'dev-inbox'} doctor`) },
      { id: 'di-restart', label: 'Dev Inbox: restart the event stream', run: () => api.inboxRestart() },
    ] : []),
    ...([['auto', 'from 80% CPU or memory'], ['always', 'always shown'], ['off', 'never shown']] as const).map(([m, text]) => ({ id: `load-${m}`, label: `Load widget: ${text}`, hint: settings.monitor === m ? 'current' : 'CPU, memory, disk', run: () => saveSettings({ monitor: m }) })),
    { id: 'motion', label: `Full animations (higher CPU usage): ${settings.fullAnimations ? 'on → turn off' : 'off → turn on'}`, run: () => saveSettings({ fullAnimations: !settings.fullAnimations }) },
    { id: 'art', label: `Viper background art: ${settings.backgroundArt ? 'on → turn off' : 'off → turn on'}`, run: () => saveSettings({ backgroundArt: !settings.backgroundArt }) },
    ...THEME_NAMES.map((th) => ({ id: `theme-${th}`, label: `Theme: ${th}`, hint: settings.theme === th ? 'current' : '', run: () => saveSettings({ theme: th }) })),
    { id: 'links', label: `Links open in: ${settings.links === 'browser' ? 'browser panel → switch to default browser' : 'default browser → switch to browser panel'}`, run: () => saveSettings({ links: settings.links === 'browser' ? 'external' : 'browser' }) },
    { id: 'option-meta', label: `Option as Meta: ${settings.macOptionIsMeta ? 'on → turn off' : 'off → turn on'}`, run: () => saveSettings({ macOptionIsMeta: !settings.macOptionIsMeta }) },
    { id: 'font-bigger', label: 'Bigger text', hint: '⌘=', run: () => fontSize(1) },
    { id: 'font-smaller', label: 'Smaller text', hint: '⌘-', run: () => fontSize(-1) },
    { id: 'settings', label: 'Open settings file', hint: '⌘,', run: () => api.openSettingsFile() },
    { id: 'snow', label: '/snow', hint: fx.snow ? 'stop the snow' : 'let it snow', run: () => setFx((f) => ({ ...f, snow: !f.snow })) },
    { id: 'matrix', label: '/matrix', hint: fx.matrix ? 'stop the rain' : 'green rain', run: () => setFx((f) => ({ ...f, matrix: !f.matrix })) },
    { id: 'quiz', label: '/quiz', hint: 'interview-style questions: pick a topic', run: () => openQuiz() },
    ...TOPICS.map((t) => ({ id: `quiz-${t.id}`, label: `/quiz ${t.aliases[0] ?? t.id}`, hint: t.name, run: () => openQuiz(t.id) })),
    ...agentItems(),
    { id: 'toggle-links', label: 'Toggle links and learning', hint: '⇧⌘L', run: () => toggleSide('links') },
    { id: 'toggle-guide', label: 'Guide: what ViperTerm needs', hint: '⇧⌘G', run: () => toggleSide('guide') },
    { id: 'next-attention', label: 'Next tab that needs you', hint: '⌘J', run: nextAttention },
    { id: 'copy-output', label: 'Copy the last command output', hint: '⌥⌘C', run: () => copyOutput(activePane) },
    { id: 'external-page', label: 'Open the browser panel page in your default browser', hint: '⌥⌘O', run: () => openInDefaultBrowser() },
    ...settings.profiles.map((x) => ({ id: `profile-${x.id}`, label: `Team profile: ${x.name}${x.id === settings.activeProfile ? ' (active)' : ''}`, hint: 'environments', run: () => saveSettings({ activeProfile: x.id }) })),
    ...(settings.profiles.length ? [{ id: 'profile-own', label: 'Team profile: my own environments', hint: 'environments', run: () => saveSettings({ activeProfile: '' }) }] : []),
    { id: 'learning', label: `Learning lists: ${settings.bookmarks.builtIn ? 'shown → hide' : 'hidden → show'}`, run: () => saveSettings({ bookmarks: { ...settings.bookmarks, builtIn: !settings.bookmarks.builtIn } }) },
    ...teamLinks.map((b) => ({ id: `bm-team-${b.url}`, label: `Link: ${b.name}`, hint: activeProfile?.name ?? 'team', run: () => openBookmark(b.url, false) })),
    ...bookmarkGroups(settings.bookmarks).flatMap((g) => g.items.map((b) => ({ id: `bm-${g.id}-${b.url}`, label: `Link: ${b.name}`, hint: g.title, run: () => openBookmark(b.url, false) }))),
    { id: 'skills', label: `Agent skills: install or update ${settings.skillPacks.map(skillPackName).join(', ') || '(none set)'}`, hint: 'Claude Code, Codex, Cursor', run: () => installSkills(settings.skillPacks) },
    { id: 'snake', label: '/snake', hint: 'the viper mini game', run: () => setGame('snake') },
    { id: 'vipi', label: `${settings.vipi.name} on the status line: ${settings.vipi.enabled ? 'on → hide' : 'off → show'}`, hint: 'vt pet', run: () => saveSettings({ vipi: { ...settings.vipi, enabled: !settings.vipi.enabled } }) },
    { id: 'vipi-celebrate', label: `Celebrate a long command that passes after failing: ${settings.vipi.celebrate ? 'on → turn off' : 'off → turn on'}`, hint: 'vt pet celebrate', run: () => saveSettings({ vipi: { ...settings.vipi, celebrate: !settings.vipi.celebrate } }) },
    { id: 'vipi-party', label: '/party', hint: 'snakes across the window', run: () => setCelebration({ command: 'vt pet party', attempts: 1, at: Date.now() }) },
    { id: 'sprint', label: '/sprint', hint: 'type a command fast', run: () => setGame('sprint') },
    { id: 'about', label: 'About ViperTerm', hint: 'version, Apple Silicon or Intel', run: () => void api.about().then((a) => { setAbout(a); setGame('about'); }) },
    ...(envs.list.length
      ? linksFor(envs, localStorage.getItem('env') ?? envs.list[0].name, guessFor(activePane)).map((l) => ({ id: `env-${l.name}`, label: `Open ${l.name} · ${l.env}${l.component ? ` · ${l.component}` : ''}`, hint: 'environment link', run: () => openEnvLink(l) }))
      : []),
    ...recentDirs.map((d) => ({ id: `dir-${d}`, label: `Open folder: ${d.replace(api.home, '~')}`, hint: 'new tab', run: () => newTab({ cwd: d }) })),
    ...tabs.map((t, i) => ({ id: `go-${t.id}`, label: `Go to tab ${i + 1}: ${terminals.get(t.active)?.label() ?? ''}`, run: () => setActiveTab(i) })),
  ];
  /** ⌘P: every pane (the ones that need you first), Inbox cards and recent folders, in one list. */
  function gotoItems(): PaletteItem[] {
    const panes = tabs.flatMap((t, ti) => paneIds(t.layout).map((id) => ({ t, ti, p: terminals.get(id) }))).filter((x): x is { t: Tab; ti: number; p: TermPane } => !!x.p);
    const rank = (p: TermPane) => STATUS_RANK.indexOf(p.status());
    const paneItems = [...panes]
      .sort((a, b) => rank(a.p) - rank(b.p) || a.ti - b.ti)
      .map(({ t, ti, p }) => {
        const d = p.describe(t.active === p.id ? t.name : undefined);
        const where = p.cwd?.replace(api.home, '~');
        const status = STATUS_TEXT[p.status()];
        return { id: `gp-${p.id}`, label: `${d.title}${d.detail ? ` · ${d.detail}` : ''}`, hint: [`tab ${ti + 1}`, status, where].filter(Boolean).join(' · '), run: () => void focusPane(p.id) };
      });
    const cards = !inboxEnabled ? [] : [...inbox.cards.values()]
      .filter((c) => c.bucket !== 'digest')
      .map((c) => ({ id: `gc-${c.id}`, label: `Inbox: ${c.title}`, hint: [c.bucket === 'now' ? 'needs you now' : 'today', c.category].filter(Boolean).join(' · '), run: () => openCard(c) }));
    const dirs = recentDirs.map((d) => ({ id: `gd-${d}`, label: `Folder: ${d.replace(api.home, '~')}`, hint: 'new tab', run: () => newTab({ cwd: d }) }));
    return [...paneItems, ...cards, ...dirs];
  }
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

  // ---- smoke test (VIPERTERM_SMOKE): a scripted run through the app, see smoke.ts ----
  const smokeCtx = useRef({ terminals, inboxRef, actions, setSide, setFx, setGame, openQuiz, saveSettings, setPalette, getActivity: () => activity, getDeployOffer: () => deployOffer, getTabs: () => tabsRef.current, getAgents: () => agents, nextAttention, copyOutput: () => copyOutput(activePane) });
  smokeCtx.current = { terminals, inboxRef, actions, setSide, setFx, setGame, openQuiz, saveSettings, setPalette, getActivity: () => activity, getDeployOffer: () => deployOffer, getTabs: () => tabsRef.current, getAgents: () => agents, nextAttention, copyOutput: () => copyOutput(activePane) };
  useEffect(() => {
    if (api.smoke) void runSmoke(() => smokeCtx.current);
  }, []);

  const sideOpen = !!side;
  const rects = shownBoard && paneRects(shownBoard);
  const sideTabs = settings.tabBar === 'side';
  const tabBar = (
    <TabBar
      side={sideTabs}
      tabs={tabs}
      activeTab={activeTab}
      terminals={terminals}
      renaming={renaming}
      setRenaming={setRenaming}
      onSelect={setActiveTab}
      onRename={(id, name) => setTabs((ts) => ts.map((x) => (x.id === id ? { ...x, name } : x)))}
      onClose={closeTab}
      onNew={() => newTab()}
      onNewAgent={() => setPalette('agents')}
      tiled={shownBoard ? paneIds(shownBoard) : []}
      onBoard={toggleBoard}
      onGrab={(id, e) => grabTab(id, e, true)}
    />
  );
  return (
    <div className={`app ${sideOpen ? 'with-side' : ''}`}>
      <div className="titlebar">
        <ViperEye className="logo" />
        {sideTabs ? (
          <div className="title-current">{activePane?.describe(activeTabObj?.name).title}</div>
        ) : (
          tabBar
        )}
        <div className="title-actions">
          {attentionCount + yourTurnCount > 0 && (
            <button className={`needs-chip ${attentionCount ? 'bad' : ''}`} onClick={nextAttention} title="Jump to the next tab that needs you (⌘J)" data-needs-chip>
              {attentionCount ? `${attentionCount} needs you` : `${yourTurnCount} your turn`} · ⌘J
            </button>
          )}
          <UpdateButton state={update} onClick={() => void updateStep()} />
          <FocusMode
            settings={settings.focus}
            inboxEnabled={inboxEnabled}
            save={(f) => saveSettings({ focus: { ...settings.focus, ...f } })}
            hidePanel={() => setSide(undefined)}
            nowCards={!inboxEnabled ? [] : [...inbox.cards.values()].filter((c) => c.bucket === 'now').map((c) => ({ id: c.id, title: c.title }))}
            focusPane={(id) => void focusPane(id)}
          />
          {inboxEnabled && (
            <button className={side === 'inbox' ? 'on' : ''} onClick={() => toggleSide('inbox')} title="Inbox (⌘I)">
              Inbox{nowCount ? <span className="badge">{nowCount}</span> : null}
            </button>
          )}
          <button className={side === 'browser' ? 'on' : ''} onClick={() => toggleSide('browser')} title="Browser (⌘B)">
            Browser
          </button>
          <button onClick={() => setPalette('commands')} title="Command palette (⇧⌘P)">
            ⌘
          </button>
        </div>
      </div>
      <div className="main">
        {sideTabs && tabBar}
        <div className="workspace" ref={workspace}>
          {settings.vipi.enabled && activeTabObj && (() => {
            const panes = paneIds(activeTabObj.layout).map((pid) => terminals.get(pid)).filter(Boolean) as TermPane[];
            const ended = terminals.all().filter((p) => p.finished && p !== activePane).sort((a, b) => a.finished!.at - b.finished!.at)[0];
            const d = ended?.describe(tabs.find((t) => t.active === ended.id)?.name);
            const finished = ended && { label: ended.finished!.text ?? [d?.title, d?.detail].filter(Boolean).join(' · '), failed: ended.finished!.failed };
            const mood = vipiMood({
              now: Date.now(),
              state: vipi,
              running: panes.some((p) => !!p.current || p.status() === 'working'),
              needsYou: attentionCount > 0,
              finished: !!finished,
              lastActive: Math.max(0, ...terminals.all().map((p) => Math.max(p.lastOutput, p.last?.end ?? 0))),
            });
            const onClick = () => {
              const clickedAt = Date.now();
              const clicks = countClick(vipiClicks.current, clickedAt);
              const restedAt = clicks.count === 1 ? vipi.clickedAt : vipiClicks.current.restedAt;
              vipiClicks.current = { ...vipiClicks.current, ...clicks, restedAt, lesson: vipiClicks.current.lesson };
              if (clicks.lesson) {
                const lesson = pickLesson(vipiClicks.current.lesson);
                vipiClicks.current.lesson = lesson;
                setCelebration({ command: '', attempts: 1, lesson, at: clickedAt });
                // The clicks were for the viper: they start no rest.
                return setVipi((v) => ({ ...v, clickedAt: restedAt }));
              }
              // A click that takes you somewhere starts no rest either: the next tab to finish still shows.
              if (attentionCount) return nextAttention();
              if (ended) return void focusPane(ended.id);
              setVipi((v) => ({ ...v, clickedAt }));
            };
            return <Vipi name={settings.vipi.name} state={vipi} mood={mood} finished={finished} onClick={onClick} />;
          })()}
          {tabs.map((t, i) => {
            const rect = rects?.get(t.id);
            const pane = terminals.get(t.active);
            return (
            <div key={t.id} className={`tab-body ${t.zoomed ? 'zoom' : ''} ${rect ? 'tile' : ''} ${i === activeTab ? 'current' : ''}`} style={rect ? { display: 'flex', ...tileStyle(rect) } : { display: i === activeTab ? 'flex' : 'none' }} data-tile={rect ? t.id : undefined}>
              {rect && <TileHead {...(pane?.describe(t.name) ?? { title: t.name ?? 'shell' })} status={pane?.status() ?? 'idle'} onGrab={(e) => { showTab(t.id); grabTab(t.id, e, false); }} onAlone={() => showAlone(t.id)} onRemove={() => removeTile(t.id)} />}
              <div className="tile-body">
              <LayoutView
                zoomed={t.zoomed}
                node={t.layout}
                terminals={terminals}
                active={i === activeTab ? t.active : ''}
                onFocus={(id) => {
                  if (id !== t.active || i !== activeRef.current) focusPane(id);
                  else terminals.get(id)?.seen();
                }}
                onRatio={(path, r) => setTabs((ts) => ts.map((x) => (x.id === t.id ? { ...x, layout: setRatio(x.layout, path, r) } : x)))}
                findFor={findFor}
                findBar={findFor && terminals.get(findFor) ? <FindBar pane={terminals.get(findFor)!} onClose={() => setFindFor(undefined)} /> : null}
              />
              </div>
            </div>
            );
          })}
          {shownBoard && <BoardLines board={shownBoard} onRatio={(path, r) => setBoard(setRatio(shownBoard, path, r))} />}
          {drag && <DropHint drag={drag} rects={boardRects(shownBoard, activeTabObj?.id)} />}
          <LoadWidget mode={settings.monitor} top={(shownBoard ? 34 : 10) + (findFor ? 44 : 0)} setMode={(monitor) => saveSettings({ monitor })} />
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
            browserCovered={!!palette || !!game || !!welcome || !!picture}
            activity={activity}
            showCommand={showCommand}
            envs={envs}
            guessComponent={guessFor(activePane)}
            openEnvLink={openEnvLink}
            insertEnvExample={insertEnvExample}
            settings={settings}
            activeProfile={activeProfile}
            teamLinks={teamLinks}
            teamName={activeProfile?.name}
            bookmarks={settings.bookmarks}
            openLink={openBookmark}
            installSkills={() => installSkills(settings.skillPacks)}
            guide={{
              integration: !!activePane?.integration,
              shell: settings.shell ?? 'zsh',
              agents,
              inboxEnabled,
              inbox: inboxStatus,
              inboxCommand,
              skillPacks: settings.skillPacks,
              skillsMissing,
              envLinks: envs.links.length,
              bookmarks: settings.bookmarks,
              browserEnv: settings.browserEnv && settings.links === 'browser',
              demo: !!settings.devInbox.demo,
              configured: inbox.configured,
              browserApp: settings.browser.app,
              externalHosts: externalHostsRef.current,
              shellAssist: settings.shellAssist,
            }}
          />
        )}
      </div>
      {palette === 'commands' && <Palette items={commandItems} extra={urlItems} placeholder="Type a command or a web address" onClose={() => setPalette(undefined)} />}
      {palette === 'goto' && <Palette items={gotoItems()} placeholder={inboxEnabled ? 'Go to a tab, pane, agent, Inbox card or folder' : 'Go to a tab, pane, agent or folder'} empty="Nothing open yet." onClose={() => setPalette(undefined)} />}
      {palette === 'agents' && (
        <Palette
          items={agentItems()}
          placeholder="Start a coding agent in a new tab"
          empty="No coding agent found on your PATH (claude, codex, gemini, cursor-agent, opencode, aider)."
          onClose={() => setPalette(undefined)}
        />
      )}
      {welcome && (
        <WelcomeCard key={welcome.kind} welcome={welcome} version={update.current} tabBar={settings.tabBar} setTabBar={(tabBar) => saveSettings({ tabBar })} onClose={closeWelcome} openGuide={() => setSide('guide')} />
      )}
      {skillsOffer && !welcome && (
        <div className="deploy-offer skills-offer" data-skills-offer>
          <header>
            <span>🐍 Agent skills</span>
            <button className="icon" onClick={() => { sessionStorage.setItem('skills-offer', 'later'); setSkillsOffer(undefined); }}>
              ✕
            </button>
          </header>
          <p className="small">
            {skillsOffer.includes('nokibuzz/speedx')
              ? 'Add Speedx: 14 skills for Claude Code, Codex and Cursor (ticket, review, speedx, brief, smr…).'
              : `Add the skill packs ${skillsOffer.join(', ')} for Claude Code, Codex and Cursor.`}
          </p>
          <p className="muted small mono" data-skills-command>{skillInstallCommand(skillsOffer)}</p>
          <div className="chips">
            <button className="chip on" onClick={() => installSkills(skillsOffer)}>
              Install in a new tab
            </button>
            <button className="chip" onClick={() => { sessionStorage.setItem('skills-offer', 'later'); setSkillsOffer(undefined); }}>
              Not now
            </button>
            <button className="chip" onClick={() => { localStorage.setItem('skills-offer', 'never'); setSkillsOffer(undefined); }}>
              Don't ask again
            </button>
          </div>
        </div>
      )}
      {deployOffer && (
        <div className="deploy-offer" data-deploy-offer>
          <header>
            <span>🐍 Deploy finished</span>
            <button className="icon" onClick={() => setDeployOffer(undefined)}>
              ✕
            </button>
          </header>
          <p className="muted small mono">{deployOffer.cmd}</p>
          {!deployOffer.env && <p className="small">Which environment? Add its name to the command, or pick one in Envs (⌘E).</p>}
          <div className="chips">
            {deployOffer.links.map((l) => (
              <button
                key={l.name}
                className="chip on"
                onClick={() => {
                  openEnvLink(l);
                  setDeployOffer(undefined);
                }}
              >
                {l.name} · {l.env}
                {l.component ? ` · ${l.component}` : ''}
              </button>
            ))}
          </div>
        </div>
      )}
      {toast && <div className="toast" data-toast>{toast}</div>}
      {celebration && <Celebrate c={celebration} onDone={() => setCelebration(undefined)} />}
      {picture && <PictureView path={picture} onClose={closePicture} />}
      {fx.snow && <Snow />}
      {fx.matrix && <MatrixRain />}
      {game === 'quiz' && <Quiz topic={quizTopic} onClose={() => setGame(undefined)} />}
      {game === 'snake' && <SnakeMini onClose={() => setGame(undefined)} />}
      {game === 'sprint' && <TypeSprint onClose={() => setGame(undefined)} />}
      {game === 'about' && about && (
        <div className="overlay" onMouseDown={() => setGame(undefined)}>
          <div className="fun-card about" onMouseDown={(e) => e.stopPropagation()}>
            <img src={snakeLogo} alt="" width={64} height={64} />
            <h2>ViperTerm {about.version}</h2>
            <p>
              {about.arch === 'arm64' ? 'Apple Silicon (arm64), native' : about.rosetta ? 'Intel build running under Rosetta: install the universal or arm64 build' : 'Intel (x64), native'}
            </p>
            <p className="muted small">Electron {about.electron}</p>
          </div>
        </div>
      )}
      {palette === 'history' && <Palette items={historyItems} placeholder="Search your shell history (Enter types it, you press Enter to run)" empty="No history found." onClose={() => setPalette(undefined)} />}
    </div>
  );
}
