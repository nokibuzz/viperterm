import { useEffect, useRef, useState } from 'react';
import { newsSince, type Welcome } from '../shared/welcome.js';
import type { TabBarPlace } from '../shared/types.js';
import type { TabIconId } from '../shared/tabs.js';
import snakeLogo from './assets/snake.png';
import { TabIcon } from './TabIcon.js';

const AGENTS: [TabIconId, string][] = [['claude', 'Claude Code'], ['codex', 'Codex'], ['gemini', 'Gemini CLI'], ['cursor', 'Cursor'], ['opencode', 'opencode'], ['aider', 'Aider']];

function Keys({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="welcome-keys">
      {rows.map(([k, text]) => (
        <div key={k}>
          <dt><kbd>{k}</kbd></dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The tour on the first install, or the news after an update. Escape and Skip close either one. */
export function WelcomeCard({ welcome, version, tabBar, setTabBar, onClose, openGuide }: { welcome: Welcome; version: string; tabBar: TabBarPlace; setTabBar: (p: TabBarPlace) => void; onClose: () => void; openGuide: () => void }) {
  const [step, setStep] = useState(0);
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => main.current?.focus(), [step]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (welcome.kind === 'news') {
    return (
      <div className="overlay welcome" data-welcome="news">
        <div className="fun-card" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
          <h2 id="welcome-title">What’s new in ViperTerm {version}</h2>
          {newsSince(welcome.from, version).map((n) => (
            <ul key={n.version} className="welcome-news">
              {n.items.map((i) => (
                <li key={i.title}>
                  <b>{i.title}</b>
                  <span>{i.text}</span>
                </li>
              ))}
            </ul>
          ))}
          <footer>
            <span className="spacer" />
            <button ref={main} className="chip on" onClick={onClose}>Got it</button>
          </footer>
        </div>
      </div>
    );
  }

  const steps = [
    {
      title: 'Welcome to ViperTerm',
      body: (
        <>
          <img src={snakeLogo} alt="" width={72} height={72} />
          <p>Your own shell, with your dotfiles as they are. ViperTerm adds agent status, a browser and quick navigation around it.</p>
          <p className="muted">This tour takes about a minute.</p>
        </>
      ),
    },
    {
      title: 'Where do you want your tabs?',
      body: (
        <>
          <div className="welcome-places">
            {(['side', 'top'] as const).map((p) => (
              <button key={p} className={tabBar === p ? 'on' : ''} aria-pressed={tabBar === p} onClick={() => setTabBar(p)} data-place={p}>
                <span className={`welcome-mini at-${p}`}><i /><i /><i /></span>
                {p === 'side' ? 'On the side' : 'On the top'}
              </button>
            ))}
          </div>
          <Keys rows={[['⇧⌘B', 'Switch at any time'], ['⌘T', 'New tab'], ['⇧⌘R', 'Rename a tab (or double-click it)'], ['⌘D', 'Split the tab; ⇧⌘D splits down']]} />
        </>
      ),
    },
    {
      title: 'Know when an agent needs you',
      body: (
        <>
          <div className="welcome-agents">{AGENTS.map(([icon, name]) => <span key={icon}><TabIcon icon={icon} />{name}</span>)}</div>
          <p>Start an agent and its tab gets the name, the icon and the topic. It turns red when the agent asks for permission.</p>
          <Keys rows={[['⇧⌘N', 'New agent tab'], ['⌘J', 'Go to the next tab that needs you']]} />
        </>
      ),
    },
    {
      title: 'Find anything from the keyboard',
      body: <Keys rows={[['⇧⌘P', 'Every action, theme and setting'], ['⌘P', 'Go to a tab, pane or folder'], ['⌘R', 'Search your shell history'], ['⌘B', 'Browser panel; ⇧⌘-click a link to open it there']]} />,
    },
    {
      title: 'You are ready',
      body: (
        <>
          <p>The Guide checks your shell, agents and tools, and has a button for each step that is missing.</p>
          <Keys rows={[['⇧⌘G', 'Open the Guide at any time']]} />
        </>
      ),
    },
  ];
  const last = step === steps.length - 1;
  return (
    <div className="overlay welcome" data-welcome="tour" data-step={step}>
      <div className="fun-card" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <h2 id="welcome-title">{steps[step].title}</h2>
        <div className="welcome-body">{steps[step].body}</div>
        <footer>
          {!last && <button onClick={onClose} data-welcome-skip>Skip</button>}
          <span className="spacer" />
          <span className="muted small">{step + 1} of {steps.length}</span>
          {step > 0 && <button onClick={() => setStep(step - 1)}>Back</button>}
          {last && <button onClick={() => { onClose(); openGuide(); }}>Open the Guide</button>}
          <button ref={main} className="chip on" onClick={() => (last ? onClose() : setStep(step + 1))} data-welcome-next>{last ? 'Start' : 'Next'}</button>
        </footer>
      </div>
    </div>
  );
}
