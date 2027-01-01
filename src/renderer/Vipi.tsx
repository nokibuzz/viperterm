import { useEffect } from 'react';
import { SKINS, VIPI_QUIET_MS, vipiBubble, type Celebration, type VipiMood, type VipiState } from '../shared/vipi.js';
import snakeLogo from './assets/viper.png';

const SKIN_CLASS = ['emerald', 'jungle', 'ruby', 'obsidian', 'mint', 'ember'];

/**
 * Vipi: the ViperTerm viper as a small emblem on the status line. It moves only when something happens
 * (an endless animation costs processor time): a green ring is around it while something runs, it flashes green on a passing command, shakes red on a failing one, and its eyes
 * burn red when an agent needs you or another tab is done (click: go there).
 */
export function Vipi({ name, state, mood, finished, onClick }: { name: string; state: VipiState; mood: VipiMood; finished?: { label: string; failed: boolean }; onClick: () => void }) {
  const skin = SKINS[state.skin % SKINS.length];
  const bubble = vipiBubble(mood, name, finished);
  return (
    <div className="vipi-lane">
      <div
        className={`vipi ${mood} skin-${SKIN_CLASS[state.skin % SKIN_CLASS.length]}`}
        onClick={onClick}
        title={`${name} · ${state.fed} passing commands · ${skin.name} skin${mood === 'alert' || mood === 'finished' ? ' · click to go there' : ` · click to rest for ${VIPI_QUIET_MS / 60_000} min`}`}
        data-vipi={mood}
      >
        {bubble && <div className="vipi-bubble">{bubble}</div>}
        <div className="vipi-ring" />
        <div className="vipi-face" style={{ backgroundImage: `url(${snakeLogo})` }}>
          <i className="vipi-eye l" />
          <i className="vipi-eye r" />
        </div>
        {mood === 'shed' && <div className="vipi-shine" />}
      </div>
    </div>
  );
}

/** The viper strikes across the window: a long command passed after it failed, or seven clicks on Vipi (a lesson). */
export function Celebrate({ c, onDone }: { c: Celebration & { at: number }; onDone: () => void }) {
  useEffect(() => {
    const h = setTimeout(onDone, c.lesson ? 7500 : 4200);
    return () => clearTimeout(h);
  }, [c.at, c.lesson, onDone]);
  return (
    <div key={c.at} className={`celebrate ${c.lesson ? 'lesson' : ''}`} data-celebrate={c.lesson ? 'lesson' : 'green'}>
      <div className="celebrate-flash" />
      <div className="celebrate-wave" />
      <div className="celebrate-wave late" />
      <img className="celebrate-viper" src={snakeLogo} alt="" />
      <div className="celebrate-banner">
        <div className="celebrate-title">{c.lesson ?? (c.attempts > 1 ? `Green after ${c.attempts} tries` : 'Green!')}</div>
        {c.lesson ? <div className="celebrate-sign">The Viper</div> : <code>{c.command}</code>}
      </div>
    </div>
  );
}
