import type { UpdateState } from '../shared/update.js';

/** Top right: checks for a new version, downloads it, then restarts into it. */
export function UpdateButton({ state, onClick }: { state: UpdateState; onClick: () => void }) {
  const { status, latest, progress } = state;
  const lit = status === 'available' || status === 'ready';
  const label = { available: `Update to ${latest}`, downloading: `Updating ${progress ?? 0}%`, ready: 'Restart to update', installing: 'Restarting…', checking: 'Checking…', idle: 'Update', latest: 'Update', error: 'Update' }[status];
  const tip = { available: `ViperTerm ${latest} is out. Click to download it.`, downloading: `Downloading ViperTerm ${latest}`, ready: `ViperTerm ${latest} is ready. Restart to use it.`, installing: '', checking: '', idle: 'Check for updates', latest: `ViperTerm ${state.current} is the latest version. Click to check again.`, error: state.error }[status];
  return (
    <button className={`update-button ${lit ? 'lit' : ''}`} disabled={status === 'downloading' || status === 'installing' || status === 'checking'} onClick={onClick} title={tip} data-update={status}>
      ↑ {label}
    </button>
  );
}
