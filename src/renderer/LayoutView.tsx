import { useEffect, useRef } from 'react';
import type { LayoutNode } from '../shared/types.js';
import { api } from './api.js';
import { formatDuration, type Terminals } from './terminals.js';

/** Renders a tab's split tree. Each leaf hosts an existing terminal element; nothing is re-created on resize. */
export function LayoutView(props: { node: LayoutNode; path?: string; terminals: Terminals; active: string; onFocus: (id: string) => void; onRatio: (path: string, ratio: number) => void; findFor?: string; findBar?: React.ReactNode; zoomed?: string }) {
  const { node, path = '' } = props;
  if (node.type === 'pane') return <PaneHost id={node.id} {...props} />;
  return (
    <div className={`split ${node.dir}`}>
      <div className="split-child" style={{ flexBasis: `${node.ratio * 100}%` }}>
        <LayoutView {...props} node={node.a} path={`${path}a`} />
      </div>
      <Divider dir={node.dir} onRatio={(r) => props.onRatio(path, r)} />
      <div className="split-child" style={{ flexBasis: `${(1 - node.ratio) * 100}%` }}>
        <LayoutView {...props} node={node.b} path={`${path}b`} />
      </div>
    </div>
  );
}

function Divider({ dir, onRatio }: { dir: 'row' | 'column'; onRatio: (r: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const onDown = (e: React.PointerEvent) => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    e.preventDefault();
    const rect = parent.getBoundingClientRect();
    const move = (ev: PointerEvent) => onRatio(dir === 'row' ? (ev.clientX - rect.left) / rect.width : (ev.clientY - rect.top) / rect.height);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging');
    };
    document.body.classList.add('dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return <div ref={ref} className={`divider ${dir}`} onPointerDown={onDown} />;
}

function PaneHost({ id, terminals, active, onFocus, findFor, findBar, zoomed }: { id: string; terminals: Terminals; active: string; onFocus: (id: string) => void; findFor?: string; findBar?: React.ReactNode; zoomed?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const pane = terminals.get(id);
  useEffect(() => {
    if (host.current && pane) pane.attach(host.current);
  }, [pane]);
  if (!pane) return <div className="pane missing" />;
  const last = pane.current ?? pane.last;
  const running = !!pane.current;
  const failed = !running && last?.exit !== undefined && last.exit !== 0;
  return (
    <div className={`pane ${id === active ? 'active' : ''} ${id === zoomed ? 'zoomed' : ''}`} onMouseDown={() => onFocus(id)} data-pane={id}>
      <div className="pane-term" ref={host} />
      {findFor === id && findBar}
      <div className="pane-foot">
        <span className="foot-cwd" title={pane.cwd}>
          {pane.cwd ? (api.home && pane.cwd.startsWith(api.home) ? `~${pane.cwd.slice(api.home.length)}` : pane.cwd.replace(/^\/Users\/[^/]+/, '~')) : ''}
        </span>
        {pane.agent && <span className={`foot-agent ${pane.status()}`}>{pane.agent} · {pane.status() === 'working' ? 'working' : 'your turn'}</span>}
        {last?.text && (
          <span className={`foot-cmd ${running ? 'running' : failed ? 'fail' : 'ok'}`} title={last.text}>
            {running ? '●' : failed ? `✗ ${last.exit}` : '✓'} {last.text.length > 48 ? `${last.text.slice(0, 47)}…` : last.text}
            {!running && last.end ? ` · ${formatDuration((last.end - last.start) / 1000)}` : ''}
          </span>
        )}
      </div>
    </div>
  );
}
