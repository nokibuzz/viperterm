import { useEffect, useRef, useState } from 'react';
import type { TermPane } from './terminals.js';

const DECORATIONS = { matchBackground: '#e8c54766', activeMatchBackground: '#3ddc84aa', matchOverviewRuler: '#e8c547', activeMatchColorOverviewRuler: '#3ddc84' };

export function FindBar({ pane, onClose }: { pane: TermPane; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [result, setResult] = useState<{ index: number; count: number }>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    const sub = pane.search.onDidChangeResults((r) => setResult({ index: r.resultIndex, count: r.resultCount }));
    return () => {
      sub.dispose();
      pane.search.clearDecorations();
    };
  }, [pane]);
  const find = (back = false) => {
    if (!q) return;
    if (back) pane.search.findPrevious(q, { decorations: DECORATIONS });
    else pane.search.findNext(q, { decorations: DECORATIONS });
  };
  return (
    <div className="findbar" onMouseDown={(e) => e.stopPropagation()}>
      <input
        ref={input}
        value={q}
        placeholder="Find"
        spellCheck={false}
        onChange={(e) => {
          setQ(e.target.value);
          if (e.target.value) pane.search.findNext(e.target.value, { incremental: true, decorations: DECORATIONS });
          else pane.search.clearDecorations();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onClose();
            pane.focus();
          } else if (e.key === 'Enter') find(e.shiftKey);
        }}
      />
      <span className="find-count">{q && result ? (result.count ? `${result.index + 1}/${result.count}` : '0') : ''}</span>
      <button onClick={() => find(true)} title="Previous (Shift+Enter)">↑</button>
      <button onClick={() => find(false)} title="Next (Enter)">↓</button>
      <button
        onClick={() => {
          onClose();
          pane.focus();
        }}
        title="Close (Esc)"
      >
        ✕
      </button>
    </div>
  );
}
