import type { TabIconId } from '../shared/tabs.js';
import eye from './assets/eye.png';
import { MARKS } from './marks.js';

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Drawn for ViperTerm, where Simple Icons has no mark. */
const DRAWN: Partial<Record<TabIconId, { color: string; node: React.ReactNode }>> = {
  codex: { color: '#10a37f', node: <path d="M12 2.4l8.3 4.8v9.6L12 21.6l-8.3-4.8V7.2zM8.4 9.3l2.7 2.7-2.7 2.7M13.2 15h3" {...stroke} /> },
  aider: { color: '#3fae5a', node: <path d="M4.5 20.3L12 3.8l7.5 16.5M7.5 14.4h9" {...stroke} /> },
  java: { color: '#e8833a', node: <path d="M4 11h12.5v5a4.5 4.5 0 0 1-4.5 4.5H8.5A4.5 4.5 0 0 1 4 16zM16.5 12.5h1.3a2.4 2.4 0 0 1 0 4.8h-1.5M8 2.5c-1.5 2 1.5 3 0 5M12.5 2.5c-1.5 2 1.5 3 0 5" {...stroke} strokeWidth={2} /> },
};

/** The color of a tab's icon: it also tints the tab on the side. */
export const iconColor = (icon: TabIconId): string => DRAWN[icon]?.color ?? MARKS[icon]?.color ?? 'var(--accent)';

/** The viper's eye, fading into whatever is behind it. */
export function ViperEye({ className = '' }: { className?: string }) {
  return (
    <span className={`viper-eye ${className}`} aria-hidden="true">
      <i style={{ backgroundImage: `url(${eye})` }} />
    </span>
  );
}

export function TabIcon({ icon }: { icon: TabIconId }) {
  const drawn = DRAWN[icon];
  const mark = MARKS[icon];
  if (!drawn && !mark) return <span className="tab-icon eye" data-tab-icon={icon}><ViperEye /></span>;
  return (
    <svg className="tab-icon" style={{ color: iconColor(icon) }} viewBox="0 0 24 24" aria-hidden="true" data-tab-icon={icon}>
      {drawn ? drawn.node : <path d={mark!.d} fill="currentColor" />}
    </svg>
  );
}
