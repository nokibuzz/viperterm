import { paneRects, splitLines, type Rect, type Side } from '../shared/layout.js';
import type { LayoutNode } from '../shared/types.js';
import { STATUS_TEXT } from './TabBar.js';
import type { PaneStatus } from './terminals.js';

/** Several tabs on one screen. Each tab is a tile; the tiles' places come from the same tree as splits. */

/** The keyboard stays in the terminal. */
export const keepFocus = (e: React.MouseEvent) => e.preventDefault();
const pct = (v: number) => `${v * 100}%`;
export const tileStyle = (r: Rect): React.CSSProperties => ({ left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) });

/** A tile's title: drag it to move the tile, double-click it to show this tab alone. */
export function TileHead(props: { title: string; detail?: string; status: PaneStatus; onGrab: (e: React.PointerEvent) => void; onAlone: () => void; onRemove: () => void }) {
  return (
    <div className="tile-head" onMouseDown={keepFocus} onPointerDown={props.onGrab} onDoubleClick={props.onAlone} title="Drag to move this tab · double-click to show it alone" data-tile-head>
      <span className={`dot ${props.status}`} />
      <span className="tile-title">{props.title}</span>
      {props.detail && <span className="tile-detail">{props.detail}</span>}
      <span className="spacer" />
      {STATUS_TEXT[props.status] && <span className={`tab-status ${props.status}`}>{STATUS_TEXT[props.status]}</span>}
      <button onClick={props.onAlone} title="Show this tab alone (⌥⌘G brings the others back)">⤢</button>
      <button onClick={props.onRemove} title="Take it off this screen. The tab stays open.">−</button>
    </div>
  );
}

/** The lines between tiles: drag one to resize. */
export function BoardLines({ board, onRatio }: { board: LayoutNode; onRatio: (path: string, ratio: number) => void }) {
  const onDown = (e: React.PointerEvent<HTMLDivElement>, dir: 'row' | 'column', box: Rect, path: string) => {
    const area = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!area) return;
    e.preventDefault();
    const move = (ev: PointerEvent) => onRatio(path, dir === 'row' ? ((ev.clientX - area.left) / area.width - box.x) / box.w : ((ev.clientY - area.top) / area.height - box.y) / box.h);
    followPointer(move, () => {});
  };
  return splitLines(board).map(({ path, dir, ratio, box }) => (
    <div
      key={`${path}|${dir}`}
      className={`tile-line ${dir}`}
      style={dir === 'row' ? { left: pct(box.x + box.w * ratio), top: pct(box.y), height: pct(box.h) } : { top: pct(box.y + box.h * ratio), left: pct(box.x), width: pct(box.w) }}
      onMouseDown={keepFocus}
      onPointerDown={(e) => onDown(e, dir, box, path)}
      data-tile-line={path || 'root'}
    />
  ));
}

/** Calls `move` until the button is released; `end` gets false when the drag was cancelled. */
export function followPointer(move: (e: PointerEvent) => void, end: (dropped: boolean) => void): void {
  const done = (dropped: boolean) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    document.body.classList.remove('dragging');
    end(dropped);
  };
  const up = () => done(true);
  const cancel = () => done(false);
  document.body.classList.add('dragging');
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
}

export interface TileDrag {
  id: string;
  label: string;
  x: number;
  y: number;
  /** The tile under the pointer and where the dragged one would go. */
  target?: string;
  zone?: Side | 'swap';
}

/** Where the dragged tab will land, and its name at the pointer. */
export function DropHint({ drag, rects }: { drag: TileDrag; rects: Map<string, Rect> }) {
  const r = drag.target ? rects.get(drag.target) : undefined;
  let place = r;
  if (r && drag.zone && drag.zone !== 'swap') {
    const half = { ...r, ...(drag.zone === 'left' || drag.zone === 'right' ? { w: r.w / 2 } : { h: r.h / 2 }) };
    place = { ...half, x: drag.zone === 'right' ? r.x + r.w / 2 : r.x, y: drag.zone === 'bottom' ? r.y + r.h / 2 : r.y };
  }
  return (
    <>
      {place && <div className="drop-hint" style={tileStyle(place)} data-drop={drag.zone}>{drag.zone === 'swap' ? '⇄ swap' : ''}</div>}
      <div className="drag-label" style={{ left: drag.x + 12, top: drag.y + 10 }}>{drag.label}</div>
    </>
  );
}

export const boardRects = (board: LayoutNode | undefined, active?: string): Map<string, Rect> => (board ? paneRects(board) : new Map(active ? [[active, { x: 0, y: 0, w: 1, h: 1 }]] : []));
