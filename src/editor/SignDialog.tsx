import { useTr, tr } from '../i18n/appText';
import { useEffect, useMemo, useState } from 'react';
import type { MapObject } from '../model/types';
import { qrSvg } from '../model/qr';
import type { MapRepository } from '../storage/repository';
import { markSignPrinted } from '../model/gettingStarted';
import { Dialog } from '../ui/Dialog';
import { objectDisplayName } from './CanvasStage';
import { pinnedPicture, printSigns, qrInches, scanFeet, SIGN_SIZES, type SignSize } from '../render/qrSign';
import { signNeedsSignIn, signUrl } from '../model/signSpots';
import { currentFloor, useEditor } from './store';
import { floorImage } from './view';
import { printPalette } from '../theme';
import { copyText } from '../ui/copyText';
import { SignLanguageField } from '../ui/SignLanguageField';
import { useLanguage } from '../i18n/useLanguage';
import { textIn } from '../i18n/appText';
import type { LanguageCode } from '../i18n/languages';

export interface SignLink {
  url: string;
  /** The site the map belongs to, for the top of the sign. */
  site?: string;
  /** The code asks people to sign in (a private map, online). */
  signIn: boolean;
  /** Things to sort out before the sign goes up, in plain words. */
  warnings: string[];
}

/**
 * The link a sign's QR code holds. Online, a public map gets the site's public link (no
 * sign-in, so visitors can scan it); otherwise the employee link. Either way it names the
 * map, so a site with two live maps still opens the right one.
 */
export async function signLink(repo: MapRepository, mapId: string, objectId: string, place: string): Promise<SignLink> {
  const base = `${window.location.origin}${window.location.pathname}`;
  const warnings: string[] = [];
  const [published, summary] = await Promise.all([
    repo.getPublishedMap(mapId).catch(() => null),
    repo.listMaps().then(
      (l) => l.find((m) => m.id === mapId),
      () => undefined,
    ),
  ]);
  if (!published)
    warnings.push(
      tr(
        'This map isn’t published yet. Publish it before the sign goes up, or the code opens to a map that isn’t there.',
      ),
    );
  else if (!published.floors.some((f) => f.objects.some((o) => o.id === objectId)))
    warnings.push(
      tr('{place} was added after the last publish. Publish the map so the sign’s code shows “You are here”.', {
        place,
      }),
    );
  const online = !!repo.setMapPublic;
  const signIn = signNeedsSignIn(online, summary?.isPublic, summary?.siteSlug);
  if (signIn)
    warnings.push(
      tr(
        'Only people signed in to this site can open this code. To let visitors scan it, make the map public on the Maps page, then make the sign again.',
      ),
    );
  const url = signUrl({ base, mapId, objectId, siteSlug: summary?.siteSlug, isPublic: summary?.isPublic });
  return { url, site: summary?.site, signIn, warnings };
}

/** Make a printed "You are here" sign for one object: pick a size, check the link, print. */
export function SignDialog({
  repo,
  mapId,
  objectId,
  onClose,
}: {
  repo: MapRepository;
  mapId: string;
  objectId: string;
  onClose: () => void;
}) {
  const t = useTr();
  const doc = useEditor((s) => s.doc)!;
  const floor = useEditor((s) => currentFloor(s))!;
  const obj = floor.objects.find((o) => o.id === objectId) as MapObject | undefined;
  const place = obj ? objectDisplayName(obj) : '';
  const [link, setLink] = useState<SignLink | null>(null);
  const [size, setSize] = useState<SignSize>('letter');
  const [withMap, setWithMap] = useState(true);
  const [lang, setLang] = useState<LanguageCode>(() => useLanguage.getState().code);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void signLink(repo, mapId, objectId, place).then((l) => alive && setLink(l));
    return () => {
      alive = false;
    };
  }, [repo, mapId, objectId, place]);
  const preview = useMemo(
    () => (link ? qrSvg(link.url, { label: t('QR code for {place}', { place }) }) : ''),
    [link, place, t],
  );

  if (!obj) return null;
  const mapOn = withMap && size !== 'card';

  const print = async () => {
    if (!link) return;
    // Opened before anything slow, while the click still counts, so pop-up blockers allow it.
    const w = window.open('', '_blank');
    if (!w) {
      useEditor.getState().notify({
        tone: 'error',
        message: tr('The print window was blocked. Allow pop-ups for this site and try again.'),
      });
      return;
    }
    setBusy(true);
    try {
      // Signs are black on white: the floor prints light whatever the screen's theme.
      const img = mapOn ? await floorImage(printPalette('light')) : null;
      const mapPicture = img ? await pinnedPicture(img, { x: obj.x, y: obj.y }, await textIn(lang)) : undefined;
      await printSigns(
        w,
        [
          {
            url: link.url,
            place,
            floor: floor.name,
            site: link.site || doc.name,
            size,
            mapPicture,
            signIn: link.signIn,
          },
        ],
        lang,
      );
      markSignPrinted();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t('“You are here” sign for {place}', { place })}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t('Close')}
          </button>
          <button
            className="btn primary"
            disabled={!link || busy}
            onClick={() => void print()}
            data-testid="sign-print"
          >
            {busy ? t('Making the sign…') : t('Print sign')}
          </button>
        </>
      }
    >
      <p>
        {t(
          'People who scan this sign see the map open on {name}, with “You are here” on {place}. From there they can get directions to any space.',
          { name: floor.name, place },
        )}
      </p>
      {link?.warnings.map((w) => (
        <p key={w} className="callout warning" data-testid="sign-warning">
          {w}
        </p>
      ))}
      <div className="sign-setup">
        <div
          className="sign-qr-preview"
          aria-hidden={!preview}
          dangerouslySetInnerHTML={{ __html: preview }}
          data-testid="sign-qr-preview"
        />
        <fieldset className="sign-sizes">
          <legend>{t('Size')}</legend>
          {SIGN_SIZES.map((s) => (
            <label key={s.key} className="check">
              <input
                type="radio"
                name="sign-size"
                checked={size === s.key}
                onChange={() => setSize(s.key)}
                data-testid={`sign-size-${s.key}`}
              />
              <span>
                <strong>{t(s.label)}</strong>
                <br />
                <span className="muted small">
                  {t(s.use)}{' '}
                  {t('QR code {inches} in wide, scans from up to about {feet} ft.', {
                    inches: qrInches(s.key, withMap),
                    feet: scanFeet(qrInches(s.key, withMap)),
                  })}
                </span>
              </span>
            </label>
          ))}
          <label className="check">
            <input
              type="checkbox"
              checked={mapOn}
              disabled={size === 'card'}
              onChange={(e) => setWithMap(e.target.checked)}
              data-testid="sign-with-map"
            />
            {size === 'card'
              ? t('Show the floor with a pin on {place} (not on a card)', { place })
              : t('Show the floor with a pin on {place}', { place })}
          </label>
        </fieldset>
      </div>
      <SignLanguageField value={lang} onChange={setLang} />
      <div className="share-link">
        <input
          readOnly
          value={link?.url ?? t('Making the link…')}
          aria-label={t('Link in the QR code')}
          onFocus={(e) => e.currentTarget.select()}
          data-testid="sign-link"
        />
        <button
          className="btn"
          disabled={!link}
          onClick={(e) =>
            link && void copyText(link.url, e.currentTarget.previousElementSibling as HTMLInputElement).then(setCopied)
          }
        >
          {copied ? t('Copied') : t('Copy')}
        </button>
        <button
          className="btn"
          disabled={!link}
          onClick={() => link && window.open(link.url, '_blank', 'noopener')}
          data-testid="sign-try"
        >
          {t('Try it')}
        </button>
      </div>
      <p className="hint">
        {t(
          'Print at 100% (“Actual size”), not “Fit to page”, so the code stays the size shown. Scan the printed sign with a phone before you put it up.',
        )}
      </p>
    </Dialog>
  );
}
