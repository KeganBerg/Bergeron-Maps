import { useState } from 'react';
import type { MapSummary } from '../storage/repository';
import { Dialog } from '../ui/Dialog';

/**
 * Makes a published map public or private. Making it public asks the manager to tick that they
 * understand who will see it, because that choice can't be taken back from someone who already
 * opened or saved the map. Making it private needs no tick (it only takes access away) and ends
 * on a plain confirmation, so the manager knows it worked.
 */
export function PublicLinkDialog({
  map,
  link,
  onChange,
  onClose,
}: {
  map: MapSummary;
  link: string;
  /** Saves the choice. False when it didn't go through (the page then closes this and says why). */
  onChange: (on: boolean) => Promise<boolean>;
  onClose: () => void;
}) {
  const [state, setState] = useState<'ask' | 'public' | 'private'>(map.isPublic ? 'public' : 'ask');
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const change = async (on: boolean) => {
    setBusy(true);
    const saved = await onChange(on);
    setBusy(false);
    if (saved) setState(on ? 'public' : 'private');
  };

  if (state === 'private')
    return (
      <Dialog
        title={`“${map.name}” is private`}
        onClose={onClose}
        footer={
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        }
      >
        <p data-testid="now-private">Only signed-in staff at {map.site} can see it now.</p>
      </Dialog>
    );

  if (state === 'public')
    return (
      <Dialog
        title={`“${map.name}” is public`}
        onClose={onClose}
        footer={
          <>
            <button
              className="btn danger-text"
              onClick={() => void change(false)}
              disabled={busy}
              data-testid="make-private"
            >
              Make private
            </button>
            <button className="btn primary" onClick={onClose}>
              Done
            </button>
          </>
        }
      >
        <p>Anyone with this link can see it, no sign-in needed.</p>
        <div className="share-link">
          <input
            readOnly
            value={link}
            aria-label="Public link"
            onFocus={(e) => e.currentTarget.select()}
            data-testid="public-link"
          />
          <button className="btn" onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true))}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      title={`Make “${map.name}” public?`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            onClick={() => void change(true)}
            disabled={!understood || busy}
            data-testid="make-public"
          >
            Make public
          </button>
        </>
      }
    >
      <p>Anyone with the link will see the published map, no sign-in needed.</p>
      <label className="check-row">
        <input
          type="checkbox"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          data-testid="public-understood"
        />
        <span>Nothing on this map needs to stay private</span>
      </label>
    </Dialog>
  );
}
