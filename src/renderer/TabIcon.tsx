import type { TabIconId } from '../shared/tabs.js';

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const rays = Array.from({ length: 10 }, (_, i) => {
  const a = (i * Math.PI) / 5;
  const at = (r: number) => `${(8 + r * Math.sin(a)).toFixed(2)} ${(8 - r * Math.cos(a)).toFixed(2)}`;
  return `M${at(1.4)}L${at(i % 2 ? 5.6 : 6.6)}`;
}).join('');

/** Simple glyphs drawn for ViperTerm (not the vendors' logos), so an agent is recognizable at a glance. */
const GLYPHS: Record<TabIconId, React.ReactNode> = {
  claude: <path d={rays} {...stroke} />,
  codex: (
    <>
      <path d="M8 1.6l5.5 3.2v6.4L8 14.4l-5.5-3.2V4.8z" {...stroke} />
      <path d="M5.6 6.2L7.4 8l-1.8 1.8M8.8 10h2" {...stroke} />
    </>
  ),
  gemini: <path d="M8 1c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z" fill="currentColor" />,
  cursor: <path d="M3 2.2l10.4 5.2-4.6 1.4-1.9 4.6z" fill="currentColor" />,
  opencode: <path d="M5.5 2.5h-3v11h3M10.5 2.5h3v11h-3M8 6v4" {...stroke} />,
  aider: <path d="M3 13.5L8 2.5l5 11M5 9.6h6" {...stroke} />,
  command: <path d="M5 3.2l7.5 4.8L5 12.8z" {...stroke} />,
  shell: <path d="M3 4l4 4-4 4M8.5 12H13" {...stroke} />,
};

export function TabIcon({ icon }: { icon: TabIconId }) {
  return (
    <svg className={`tab-icon ${icon}`} viewBox="0 0 16 16" aria-hidden="true" data-tab-icon={icon}>
      {GLYPHS[icon]}
    </svg>
  );
}
