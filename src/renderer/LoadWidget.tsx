import { useEffect, useState } from 'react';
import { gigabytes, HIGH, monitorShown, percent, type MonitorMode, type SystemStats } from '../shared/monitor.js';
import { api } from './api.js';
import { keepFocus } from './Board.js';

const EVERY_MS = 2000;

/** Processor, memory and disk over the terminal's corner. See-through, and the mouse goes through it too. */
export function LoadWidget({ mode, top, setMode }: { mode: MonitorMode; top: number; setMode: (m: MonitorMode) => void }) {
  const [state, setState] = useState<{ stats?: SystemStats; shown: boolean }>({ shown: false });
  useEffect(() => {
    if (mode === 'off') return setState({ shown: false });
    let live = true;
    const read = () => {
      if (document.hidden) return;
      void api.systemStats().then((stats) => live && setState((s) => ({ stats, shown: monitorShown(mode, stats, s.shown) })));
    };
    read();
    const h = setInterval(read, EVERY_MS);
    return () => {
      live = false;
      clearInterval(h);
    };
  }, [mode]);
  const { stats, shown } = state;
  if (!stats || !shown || mode === 'off') return null;
  const size = (v: { used: number; total: number }) => `${gigabytes(v.used)} / ${gigabytes(v.total)} GB`;
  const rows = [
    { name: 'CPU', value: stats.cpu, text: '' },
    { name: 'Memory', value: percent(stats.memory), text: size(stats.memory) },
    ...(stats.swap ? [{ name: 'Swap', value: percent(stats.swap), text: size(stats.swap) }] : []),
    ...(stats.disk ? [{ name: 'Disk', value: percent(stats.disk), text: size(stats.disk) }] : []),
  ];
  return (
    <div className="load-widget" style={{ top }} role="status" aria-label="Computer load" data-load-widget={mode}>
      <div className="load-head" onMouseDown={keepFocus}>
        <span>Load</span>
        <button className={mode === 'always' ? 'on' : ''} onClick={() => setMode(mode === 'always' ? 'auto' : 'always')} title={mode === 'always' ? 'Always shown. Click to show it only from 80%.' : 'Shown from 80%. Click to keep it always.'}>
          {mode === 'always' ? 'always' : 'auto'}
        </button>
        <button onClick={() => setMode('off')} title="Turn the widget off (the palette turns it on again)">✕</button>
      </div>
      {rows.map(({ name, value, text }) => (
        <div key={name} className={`load-row ${(value ?? 0) >= HIGH ? 'high' : (value ?? 0) >= 60 ? 'warm' : ''}`} data-load={name}>
          <span className="load-name">{name}</span>
          <b>{value === undefined ? '…' : `${value}%`}</b>
          <span className="load-size">{text}</span>
          <i className="load-bar"><i style={{ width: `${value ?? 0}%` }} /></i>
        </div>
      ))}
    </div>
  );
}
