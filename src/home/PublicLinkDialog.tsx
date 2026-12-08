import { useTr } from '../i18n/appText';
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
  const t = useTr();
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
            {t('Done')}
          </button>
        }
      >
        <p data-testid="now-private">
          {t('The public link no longer shows this map. Only people who sign in and belong to {site} can see it.', {
            site: map.site,
          })}
        </p>
        <p>{t('People who opened the map before may still have a saved copy, a printout or a screenshot.')}</p>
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
              {t('Make private')}
            </button>
            <button className="btn primary" onClick={onClose}>
              {t('Done')}
            </button>
          </>
        }
      >
        <p>
          {t(
            'Anyone with this link can see the published map at {site} without signing in. Drafts and changes you haven’t published stay private.',
            { site: map.site },
          )}
        </p>
        <div className="share-link">
          <input
            readOnly
            value={link}
            aria-label={t('Public link')}
            onFocus={(e) => e.currentTarget.select()}
            data-testid="public-link"
          />
          <button className="btn" onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true))}>
            {copied ? t('Copied') : t('Copy')}
          </button>
        </div>
        <p className="muted">
          {t('Make private turns the link off for this map. Unpublishing or deleting the map also makes it private.')}
        </p>
      </Dialog>
    );

  return (
    <Dialog
      title={`Make “${map.name}” public?`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button
            className="btn primary"
            onClick={() => void change(true)}
            disabled={!understood || busy}
            data-testid="make-public"
          >
            {t('Make public')}
          </button>
        </>
      }
    >
      <p>
        {t(
          'Right now only people who sign in and belong to {site} can see this map. If you make it public, anyone with the site’s public link can see the published map without signing in. They can also share the link, save the map or print it.',
          { site: map.site },
        )}
      </p>
      <p>{t('Drafts and changes you haven’t published stay private.')}</p>
      <label className="check-row">
        <input
          type="checkbox"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          data-testid="public-understood"
        />
        <span>
          {t('I understand that anyone with the link can see this map. It shows nothing that must stay private.')}
        </span>
      </label>
    </Dialog>
  );
}
