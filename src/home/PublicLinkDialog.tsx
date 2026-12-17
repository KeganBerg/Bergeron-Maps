import { useTr } from '../i18n/appText';
import { useState } from 'react';
import type { MapSummary } from '../storage/repository';
import { Dialog } from '../ui/Dialog';
import { copyText } from '../ui/copyText';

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
        title={t('“{name}” is private', { name: map.name })}
        onClose={onClose}
        footer={
          <button className="btn primary" onClick={onClose}>
            {t('Done')}
          </button>
        }
      >
        <p data-testid="now-private">{t('Only signed-in staff at {site} can see it now.', { site: map.site })}</p>
      </Dialog>
    );

  if (state === 'public')
    return (
      <Dialog
        title={t('“{name}” is public', { name: map.name })}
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
        <p>{t('Anyone with this link can see it, no sign-in needed.')}</p>
        <div className="share-link">
          <input
            readOnly
            value={link}
            aria-label={t('Public link')}
            onFocus={(e) => e.currentTarget.select()}
            data-testid="public-link"
          />
          <button
            className="btn"
            onClick={(e) =>
              void copyText(link, e.currentTarget.previousElementSibling as HTMLInputElement).then(setCopied)
            }
          >
            {copied ? t('Copied') : t('Copy')}
          </button>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      title={t('Make “{name}” public?', { name: map.name })}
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
      <p>{t('Anyone with the link will see the published map, no sign-in needed.')}</p>
      <label className="check-row">
        <input
          type="checkbox"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          data-testid="public-understood"
        />
        <span>{t('Nothing on this map needs to stay private')}</span>
      </label>
    </Dialog>
  );
}
