import { useEffect, useRef, useState } from 'react';
import type { FocusMusicState, FocusSettings } from '../shared/types.js';
import { api } from './api.js';
import { chime, clock, focusGate, loadRun, nextPhase, notify, pauseRun, remaining, resumeRun, saveRun, startRun, type FocusRun, type HeldNote } from './focus.js';

const PRESETS = [25, 50, 90];

interface Summary {
  minutes: number;
  held: HeldNote[];
  newNow: string[];
}

/**
 * Focus mode, top right: a timer (25/50/90 min and a break), focus music from your own audio file, held
 * notifications (only urgent ones come through), and optionally Dev Inbox focus. At the end: a chime
 * and what arrived meanwhile.
 */
export function FocusMode(props: { inboxEnabled: boolean; settings: FocusSettings; save: (f: Partial<FocusSettings>) => void; hidePanel: () => void; nowCards: { id: string; title: string }[]; focusPane: (id: string) => void }) {
  const f = props.settings;
  const [run, setRun] = useState<FocusRun | undefined>(() => loadRun());
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [music, setMusic] = useState<FocusMusicState>({ on: false, playing: false, title: '', shown: false, volume: f.volume });
  const [held, setHeld] = useState(0);
  const [summary, setSummary] = useState<Summary>();
  const [custom, setCustom] = useState('');
  const [musicError, setMusicError] = useState('');
  const nowAtStart = useRef<Set<string>>(new Set());
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => api.onFocusMusic(setMusic), []);
  useEffect(() => {
    if (props.inboxEnabled) return;
    nowAtStart.current.clear();
    setSummary((s) => s?.newNow.length ? { ...s, newNow: [] } : s);
  }, [props.inboxEnabled]);
  useEffect(() => {
    focusGate.changed = () => setHeld(focusGate.held.length);
    return () => {
      focusGate.changed = undefined;
    };
  }, []);
  // Holding follows the setting while a focus block runs (not during the break).
  useEffect(() => {
    focusGate.holding = !!run && run.phase === 'focus' && !run.pausedAt && f.holdNotifications;
  }, [run, f.holdNotifications]);
  useEffect(() => saveRun(run), [run]);
  useEffect(() => {
    if (!run) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [run]);
  // Close the popover on a click outside it.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', away);
    return () => window.removeEventListener('mousedown', away);
  }, [open]);

  const finish = (r: FocusRun, early: boolean) => {
    const notes = focusGate.held.splice(0);
    setHeld(0);
    const newNow = props.nowCards.filter((c) => !nowAtStart.current.has(c.id)).map((c) => c.title);
    setSummary({ minutes: Math.round(((r.pausedAt ?? Date.now()) - r.startedAt) / 60_000), held: notes, newNow });
    api.focusMusic('stop');
    if (props.inboxEnabled && f.devInbox) api.inboxFocus('off');
    setRun(undefined);
    setOpen(true);
    if (!early) {
      chime();
      notify('Focus done', `${notes.length} notification${notes.length === 1 ? '' : 's'} held${newNow.length ? ` · ${newNow.length} new in Needs you now` : ''}`, undefined, true);
    }
  };

  // Time up: focus → break → done.
  useEffect(() => {
    if (!run || run.pausedAt || remaining(run, now) > 0) return;
    if (run.phase === 'focus') {
      const next = nextPhase(run, f.breakMinutes);
      if (!next) return finish(run, false);
      const notes = focusGate.held.splice(0);
      setHeld(0);
      const newNow = props.nowCards.filter((c) => !nowAtStart.current.has(c.id)).map((c) => c.title);
      setSummary({ minutes: Math.round((run.endsAt - run.startedAt) / 60_000), held: notes, newNow });
      chime();
      notify('Focus block done', `Break: ${f.breakMinutes} min. ${notes.length} notification${notes.length === 1 ? '' : 's'} held.`, undefined, true);
      api.focusMusic('pause');
      if (props.inboxEnabled && f.devInbox) api.inboxFocus('off');
      setRun(next);
      setOpen(true);
    } else {
      chime();
      notify('Break over', 'Start the next focus block when you are ready.', undefined, true);
      setRun(undefined);
    }
  }, [now, run]);

  const start = (minutes: number) => {
    if (!Number.isFinite(minutes) || minutes < 1) return;
    nowAtStart.current = new Set(props.nowCards.map((c) => c.id));
    focusGate.held.length = 0;
    setHeld(0);
    setSummary(undefined);
    // A fresh "now", so the first frame shows 25:00 and not the time left over from the last tick.
    const at = Date.now();
    setNow(at);
    setRun(startRun(minutes, at, run?.done ?? 0));
    if (f.music && f.musicFile) api.focusMusic('play', { volume: f.volume });
    if (props.inboxEnabled && f.devInbox) api.inboxFocus(minutes);
    if (f.hidePanel) props.hidePanel();
    if (minutes !== f.minutes) props.save({ minutes });
    setOpen(false);
  };

  const left = run ? remaining(run, now) : 0;
  const label = run ? `${run.phase === 'break' ? '☕' : '◎'} ${clock(left)}` : '◎ Focus';
  const track = f.musicFile ? (f.musicFile.split('/').pop() ?? '').replace(/\.[^.]+$/, '').replace(/_+/g, ' ') : '';
  const choose = async () => {
    setMusicError('');
    const r = await api.focusChooseMusic();
    if (r && !r.ok) setMusicError(r.error ?? 'Could not use that file.');
  };

  return (
    <div className="focus-wrap" ref={box}>
      <button className={`focus-btn ${run ? (run.phase === 'break' ? 'break' : 'on') : ''} ${run?.pausedAt ? 'paused' : ''}`} onClick={() => setOpen(!open)} title={run ? `${run.phase === 'break' ? 'Break' : 'Focus'}: ${clock(left)} left${held ? ` · ${held} held` : ''}` : 'Focus mode: timer, focus music, fewer interruptions'} data-focus-button>
        {label}
        {held > 0 && <span className="badge">{held}</span>}
      </button>
      {open && (
        <div className="focus-pop" data-focus-pop>
          {!run && (
            <>
              <h4>Focus</h4>
              <div className="chips">
                {PRESETS.map((m) => (
                  <button key={m} className={`chip ${m === f.minutes ? 'on' : ''}`} onClick={() => start(m)} data-focus-start={m}>
                    {m} min
                  </button>
                ))}
                <input className="focus-custom" value={custom} placeholder="min" inputMode="numeric" onChange={(e) => setCustom(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && start(Number(custom))} />
              </div>
              <label className="check">
                <input type="checkbox" checked={f.music} onChange={(e) => props.save({ music: e.target.checked })} /> Focus music
              </label>
              {f.music && (
                <div className="inline-form" data-focus-track>
                  <span className="row-sub" title={f.musicFile || 'No file yet'}>{track ? `♪ ${track}` : 'No music file yet'}</span>
                  <button onClick={() => void choose()} data-focus-choose title="An .mp3 (or .m4a, .wav…) from your Mac. ViperTerm keeps a copy and plays it on a loop.">
                    {track ? 'Change…' : 'Choose .mp3…'}
                  </button>
                  {track && (
                    <button className="icon" title="Forget this file" onClick={() => api.focusRemoveMusic()}>
                      ×
                    </button>
                  )}
                </div>
              )}
              {musicError && <p className="small notice bad">{musicError}</p>}
              <label className="check">
                <input type="checkbox" checked={f.holdNotifications} onChange={(e) => props.save({ holdNotifications: e.target.checked })} /> Hold notifications that can wait
              </label>
              {props.inboxEnabled && (
                <label className="check">
                  <input type="checkbox" checked={f.devInbox} onChange={(e) => props.save({ devInbox: e.target.checked })} /> Dev Inbox alerts: only "needs you now"
                </label>
              )}
              <label className="check">
                <input type="checkbox" checked={f.hidePanel} onChange={(e) => props.save({ hidePanel: e.target.checked })} /> Close the side panel
              </label>
              <label className="check">
                Break after a block:{' '}
                <select value={f.breakMinutes} onChange={(e) => props.save({ breakMinutes: Number(e.target.value) })}>
                  {[0, 5, 10, 15, 20].map((m) => (
                    <option key={m} value={m}>
                      {m ? `${m} min` : 'none'}
                    </option>
                  ))}
                </select>
              </label>
              <p className="muted small">Permission prompts, failed commands and bells still come. The rest waits until the block ends.</p>
            </>
          )}
          {run && (
            <>
              <div className="focus-clock">{clock(left)}</div>
              <p className="muted small">
                {run.phase === 'break' ? 'Break' : 'Focus'}
                {run.pausedAt ? ' · paused' : ''}
                {held ? ` · ${held} notification${held === 1 ? '' : 's'} held` : ''}
                {run.done ? ` · ${run.done} done today` : ''}
              </p>
              <div className="inline-form">
                {run.pausedAt ? <button onClick={() => setRun(resumeRun(run))}>Resume</button> : <button onClick={() => setRun(pauseRun(run))}>Pause</button>}
                <button onClick={() => setRun({ ...run, endsAt: run.endsAt + 5 * 60_000 })}>+5 min</button>
                {run.phase === 'break' ? (
                  <button onClick={() => start(f.minutes)}>Focus again</button>
                ) : (
                  <button onClick={() => finish(run, true)} data-focus-stop>
                    Stop
                  </button>
                )}
              </div>
            </>
          )}
          {(run || music.on) && f.music && (
            <div className="focus-music" data-focus-music>
              <div className="row-sub">{music.on ? `♪ ${music.title || track}` : track ? '♪ Music is off' : '♪ No music file: choose one in Focus'}</div>
              <div className="inline-form">
                {music.on && (music.playing ? <button onClick={() => api.focusMusic('pause')}>⏸</button> : <button onClick={() => api.focusMusic('resume')}>▶</button>)}
                {!music.on && f.musicFile && <button onClick={() => api.focusMusic('play', { volume: f.volume })}>Play</button>}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={f.volume}
                  title={`Volume ${f.volume}%`}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    props.save({ volume: v });
                    api.focusMusic('volume', { volume: v });
                  }}
                />
              </div>
              {music.error && <p className="small notice bad">{music.error}</p>}
            </div>
          )}
          {summary && (
            <div className="focus-summary" data-focus-summary>
              <h4>While you focused ({summary.minutes} min)</h4>
              {!summary.held.length && !summary.newNow.length && <p className="muted small">Nothing arrived.</p>}
              {summary.newNow.length > 0 && <p className="small">New in Needs you now: {summary.newNow.slice(0, 5).join(' · ')}{summary.newNow.length > 5 ? '…' : ''}</p>}
              {summary.held.map((n, i) => (
                <div key={i} className={`item-row ${n.paneId ? 'link' : ''}`} onClick={() => n.paneId && props.focusPane(n.paneId)}>
                  <span className="row-main">
                    <span className="row-title">{n.title}</span>
                    <span className="row-sub">{n.body}</span>
                  </span>
                </div>
              ))}
              <button className="small" onClick={() => setSummary(undefined)}>
                Clear
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
