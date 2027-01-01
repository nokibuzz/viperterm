import { useEffect, useRef, useState } from 'react';
import type { PicturePreview } from '../shared/types.js';
import { api } from './api.js';

const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** A picture from this computer over the terminal: ⌘+click its path, or `vt show <file>`. */
export function PictureView({ path, onClose }: { path: string; onClose: () => void }) {
  const [picture, setPicture] = useState<PicturePreview>();
  const [size, setSize] = useState('');
  const [full, setFull] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    setPicture(undefined);
    setSize('');
    setFull(false);
    void api.previewPicture(path).then((p) => live && setPicture(p));
    return () => void (live = false);
  }, [path]);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const open = (reveal: boolean) => {
    api.openFile(path, { reveal });
    onClose();
  };
  return (
    <div className="overlay picture" onMouseDown={onClose} data-picture={picture ? (picture.ok ? (size ? 'shown' : 'loading') : 'error') : 'loading'}>
      <div className="picture-card" role="dialog" aria-modal="true" aria-label={picture?.name ?? 'Picture'} onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <b title={path}>{picture?.name ?? path.split('/').pop()}</b>
          {picture?.ok && <span className="muted small">{[size, fileSize(picture.bytes)].filter(Boolean).join(' · ')}</span>}
          <span className="spacer" />
          <button onClick={() => open(false)}>Open in its app</button>
          <button onClick={() => open(true)}>{api.platform === 'darwin' ? 'Show in Finder' : 'Show in folder'}</button>
          <button ref={close} className="icon" onClick={onClose} title="Close (Esc)">✕</button>
        </header>
        <div className={`picture-area ${full ? 'full' : ''}`}>
          {picture?.ok && (
            <img
              src={picture.url}
              alt={picture.name}
              onClick={() => setFull(!full)}
              onLoad={(e) => setSize(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`)}
              onError={() => setPicture({ ok: false, path, name: picture.name, error: 'The file is damaged, or it is not really a picture.' })}
              title={full ? 'Click to fit the window' : 'Click for the full size'}
            />
          )}
          {picture && !picture.ok && <p className="muted">{picture.error}</p>}
        </div>
      </div>
    </div>
  );
}
