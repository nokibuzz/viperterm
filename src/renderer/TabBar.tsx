import { useEffect, useRef, useState } from 'react';
import { paneIds } from '../shared/layout.js';
import { tabIcon } from '../shared/tabs.js';
import type { LayoutNode } from '../shared/types.js';
import { api } from './api.js';
import { iconColor, TabIcon } from './TabIcon.js';
import type { PaneStatus, TermPane, Terminals } from './terminals.js';

export interface Tab {
  id: string;
  layout: LayoutNode;
  active: string;
  /** A name you gave the tab (double-click it, or ⇧⌘R). */
  name?: string;
  /** The pane that fills the tab for now (⇧⌘↩); the split comes back when you press it again. */
  zoomed?: string;
}

export const STATUS_RANK: PaneStatus[] = ['attention', 'your-turn', 'failed', 'working', 'running', 'done', 'idle', 'exited'];
export const STATUS_TEXT: Record<PaneStatus, string> = { attention: 'needs you', 'your-turn': 'your turn', failed: 'failed', working: 'working', running: 'running', done: 'done', idle: '', exited: 'exited' };

const MIN_WIDTH = 170;
const MAX_WIDTH = 380;

/** The tabs: a row in the title bar ("top") or a list on the left ("side"). */
export function TabBar(props: {
  side: boolean;
  tabs: Tab[];
  activeTab: number;
  terminals: Terminals;
  renaming?: string;
  setRenaming: (id: string | undefined) => void;
  onSelect: (index: number) => void;
  onRename: (id: string, name: string | undefined) => void;
  onClose: (index: number) => void;
  onNew: () => void;
  onNewAgent: () => void;
  /** Tabs that are on one screen now. */
  tiled: string[];
  onBoard: () => void;
  /** A press on a tab: it may become a drag onto the screen. */
  onGrab: (id: string, e: React.PointerEvent) => void;
}) {
  const { side, tabs, activeTab, terminals, renaming, setRenaming } = props;
  const [width, setWidth] = useState(() => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Number(localStorage.getItem('tabsWidth')) || 230)));
  useEffect(() => localStorage.setItem('tabsWidth', String(width)), [width]);

  // Keep the active tab in view when the list is longer than the window.
  const list = useRef<HTMLDivElement>(null);
  const activeId = tabs[activeTab]?.id;
  useEffect(() => {
    if (side) list.current?.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest' });
  }, [side, activeId]);

  const onDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const move = (ev: PointerEvent) => setWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, ev.clientX)));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging');
    };
    document.body.classList.add('dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const finishRename = (id: string, value: string) => {
    props.onRename(id, value.trim() || undefined);
    setRenaming(undefined);
  };

  const items = tabs.map((t, i) => {
    const panes = paneIds(t.layout).map((id) => terminals.get(id)).filter(Boolean) as TermPane[];
    const status = panes.map((p) => p.status()).sort((a, b) => STATUS_RANK.indexOf(a) - STATUS_RANK.indexOf(b))[0] ?? 'idle';
    const pane = terminals.get(t.active);
    const icon = tabIcon((pane ? [pane, ...panes.filter((p) => p !== pane)] : panes).map((p) => p.iconInput()));
    const d = pane?.describe(t.name) ?? { title: t.name ?? 'shell' };
    const tip = [d.title, d.detail, pane?.cwd?.replace(api.home, '~'), STATUS_TEXT[status]].filter(Boolean).join(' · ');
    return (
      <div
        key={t.id}
        className={`tab ${i === activeTab ? 'active' : ''} ${props.tiled.includes(t.id) ? 'tiled' : ''} ${status}`}
        onPointerDown={(e) => props.onGrab(t.id, e)}
        onMouseDown={() => props.onSelect(i)}
        onDoubleClick={() => setRenaming(t.id)}
        title={`${tip}\nDouble-click to rename (⇧⌘R) · drag it onto the terminal to see both`}
        data-tab-title={d.title}
        style={{ '--tint': iconColor(icon) } as React.CSSProperties}
      >
        <span className="tab-badge">
          <TabIcon icon={icon} />
          <span className={`dot ${status}`} />
        </span>
        {renaming === t.id ? (
          <input
            className="tab-rename"
            autoFocus
            defaultValue={t.name ?? ''}
            placeholder={pane?.describe().title ?? 'name'}
            title="Leave it empty for the automatic name"
            onFocus={(e) => e.target.select()}
            onMouseDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              // Escape puts the old name back first: leaving the field also saves it.
              if (e.key === 'Escape') e.currentTarget.value = t.name ?? '';
              if (e.key === 'Enter' || e.key === 'Escape') finishRename(t.id, e.currentTarget.value);
            }}
            onBlur={(e) => finishRename(t.id, e.currentTarget.value)}
          />
        ) : (
          <span className="tab-label">
            <span className="tab-title">{d.title}</span>
            {d.detail && <span className="tab-detail">{d.detail}</span>}
          </span>
        )}
        {side && (status === 'attention' || status === 'your-turn' || status === 'failed' || status === 'done') && <span className={`tab-status ${status}`}>{STATUS_TEXT[status]}</span>}
        {panes.length > 1 && <span className="tab-count" title={t.zoomed ? 'One pane fills the tab: ⇧⌘↩ shows the split again' : undefined}>{t.zoomed ? `⤢ ${panes.length}` : panes.length}</span>}
        <button
          className="tab-close"
          title="Close tab"
          onMouseDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={() => {
            if (panes.some((p) => p.busy()) && !window.confirm(`Close this tab? Something is still running.`)) return;
            props.onClose(i);
          }}
        >
          ×
        </button>
      </div>
    );
  });
  const newTab = (
    <button className="tab-new" onClick={props.onNew} title="New tab (⌘T)">
      {side ? '+ New tab' : '+'}
    </button>
  );
  const newAgent = (
    <button className="tab-agent" onClick={props.onNewAgent} title="New agent tab: Claude Code, Codex… (⇧⌘N)">
      ✦ agent
    </button>
  );
  const board = (
    <button className={`tab-board ${props.tiled.length ? 'on' : ''}`} onClick={props.onBoard} title={props.tiled.length ? 'One tab at a time (⌥⌘G)' : 'All tabs on one screen (⌥⌘G)'} aria-pressed={!!props.tiled.length} data-board-button>
      <svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.3"><rect x="1" y="1" width="5" height="5" rx="1" /><rect x="8" y="1" width="5" height="5" rx="1" /><rect x="1" y="8" width="5" height="5" rx="1" /><rect x="8" y="8" width="5" height="5" rx="1" /></svg>
    </button>
  );
  if (!side) {
    return (
      <div className="tabs">
        {items}
        {newTab}
        {newAgent}
        {board}
      </div>
    );
  }
  return (
    <nav className="tabs-side" style={{ width }} aria-label="Tabs">
      <div className="tabs-list" ref={list}>{items}</div>
      <div className="tabs-foot">
        {newTab}
        {board}
        {newAgent}
      </div>
      <div className="tabs-drag" onPointerDown={onDrag} />
    </nav>
  );
}
