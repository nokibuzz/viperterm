import { useEffect, useMemo, useRef, useState } from 'react';
import { fuzzyScore } from '../shared/osc.js';

export interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

/** One list with a filter. Used for commands (Cmd+Shift+P) and shell history (Cmd+R). */
export function Palette({ items, placeholder, onClose, empty, extra }: { items: PaletteItem[]; placeholder: string; onClose: () => void; empty?: string; extra?: (query: string) => PaletteItem[] }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => input.current?.focus(), []);
  const shown = useMemo(() => {
    const scored = items.map((it) => ({ it, s: fuzzyScore(query, `${it.label} ${it.hint ?? ''}`) })).filter((x) => x.s !== undefined) as { it: PaletteItem; s: number }[];
    if (query) scored.sort((a, b) => a.s - b.s);
    return [...(extra?.(query) ?? []), ...scored.slice(0, 200).map((x) => x.it)];
  }, [items, query, extra]);
  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    list.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }, [index]);
  const choose = (it?: PaletteItem) => {
    if (!it) return;
    onClose();
    it.run();
  };
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="palette" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          value={query}
          placeholder={placeholder}
          spellCheck={false}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
              e.preventDefault();
              setIndex((i) => Math.min(shown.length - 1, i + 1));
            } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
              e.preventDefault();
              setIndex((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter') choose(shown[index]);
          }}
        />
        <div className="palette-list" ref={list}>
          {shown.length === 0 && <div className="palette-empty">{empty ?? 'Nothing matches.'}</div>}
          {shown.map((it, i) => (
            <div key={it.id} className={`palette-item ${i === index ? 'sel' : ''}`} onMouseEnter={() => setIndex(i)} onMouseDown={() => choose(it)}>
              <span className="label">{it.label}</span>
              {it.hint && <span className="hint">{it.hint}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
