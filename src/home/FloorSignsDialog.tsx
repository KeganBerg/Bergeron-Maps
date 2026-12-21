import { useTr } from '../i18n/appText';
import { useEffect, useState } from 'react';
import type { MapDocument } from '../model/types';
import { markSignPrinted } from '../model/gettingStarted';
import { bestSignSpot, signNeedsSignIn, signSpots, signUrl, type SignSpot } from '../model/signSpots';
import { printSigns, qrInches, scanFeet, SIGN_SIZES, type SignSize } from '../render/qrSign';
import type { MapRepository, MapSummary } from '../storage/repository';
import { Dialog } from '../ui/Dialog';
import { DropdownSelect } from '../ui/DropdownSelect';
import { SignLanguageField } from '../ui/SignLanguageField';
import { useLanguage } from '../i18n/useLanguage';
import type { LanguageCode } from '../i18n/languages';

interface FloorRow {
  floorId: string;
  floor: string;
  spots: SignSpot[];
  /** The spot this floor's sign stands at; null leaves the floor out. */
  spotId: string | null;
}

/** Each floor of the published map, with the best place for its sign already picked. */
export function floorRows(doc: MapDocument): FloorRow[] {
  return doc.floors.map((f) => ({
    floorId: f.id,
    floor: f.name,
    spots: signSpots(f),
    spotId: bestSignSpot(f)?.id ?? null,
  }));
}

/**
 * "You are here" QR signs for a whole live map from the Maps page: one sign per floor, each
 * standing at that floor's elevator, stairs or door unless someone picks another place, all
 * printed together. Uses the published map, so every code opens to something visitors can see.
 */
export function FloorSignsDialog({
  repo,
  map,
  company,
  onMakePublic,
  onClose,
}: {
  repo: MapRepository;
  map: MapSummary;
  company?: string;
  /** Opens the public link setting; only offered online, where a map can be private. */
  onMakePublic?: () => void;
  onClose: () => void;
}) {
  const t = useTr();
  const [rows, setRows] = useState<FloorRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState<SignSize>('letter');
  const [lang, setLang] = useState<LanguageCode>(() => useLanguage.getState().code);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let alive = true;
    repo.getPublishedMap(map.id).then(
      (doc) => alive && (doc ? setRows(floorRows(doc)) : setFailed(true)),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [repo, map.id]);

  const online = !!repo.setMapPublic;
  const signIn = signNeedsSignIn(online, map.isPublic, map.siteSlug);
  const chosen = (rows ?? []).filter((r) => r.spotId);
  const setSpot = (floorId: string, spotId: string | null) =>
    setRows((rs) => rs && rs.map((r) => (r.floorId === floorId ? { ...r, spotId } : r)));

  const print = () => {
    // Opened straight from the click, so pop-up blockers allow it.
    const w = window.open('', '_blank');
    if (!w) return setBlocked(true);
    setBlocked(false);
    markSignPrinted();
    const base = `${window.location.origin}${window.location.pathname}`;
    void printSigns(
      w,
      chosen.map((r) => ({
        url: signUrl({ base, mapId: map.id, objectId: r.spotId!, siteSlug: map.siteSlug, isPublic: map.isPublic }),
        place: r.spots.find((s) => s.id === r.spotId)?.name ?? '',
        floor: r.floor,
        site: map.site || map.name,
        company,
        size,
        signIn,
      })),
      lang,
    );
  };

  return (
    <Dialog
      title={t('Print QR signs')}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t('Close')}
          </button>
          <button
            className="btn primary"
            disabled={chosen.length === 0}
            onClick={print}
            data-testid="floor-signs-print"
          >
            {chosen.length === 1 ? t('Print 1 sign') : t('Print {n} signs', { n: chosen.length })}
          </button>
        </>
      }
    >
      <p>
        {t(
          'One sign for each floor. People who scan it see the map open on that floor with “You are here” on the place below, and can get directions from there.',
        )}
      </p>
      {signIn && (
        <div className="callout warning" data-testid="floor-signs-private">
          <p>
            {t(
              'This map is private, so only people signed in to this site can open these codes. That suits signs for staff. To let visitors scan them, make the map public first.',
            )}
          </p>
          {onMakePublic && map.siteSlug && (
            <button className="btn small" onClick={onMakePublic} data-testid="floor-signs-make-public">
              {t('Make public')}
            </button>
          )}
        </div>
      )}
      {blocked && (
        <p className="callout warning" role="alert">
          {t('The print window was blocked. Allow pop-ups for this site and try again.')}
        </p>
      )}
      {failed && <p className="callout warning">{t('This map couldn’t be loaded. Close this and try again.')}</p>}
      {!rows && !failed && <p className="muted">{t('Loading the floors…')}</p>}
      {rows && (
        <ul className="floor-signs" data-testid="floor-signs">
          {rows.map((r) => (
            <li key={r.floorId} data-testid={`floor-sign-${r.floor}`}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!r.spotId}
                  disabled={r.spots.length === 0}
                  onChange={(e) => setSpot(r.floorId, e.target.checked ? (r.spots[0]?.id ?? null) : null)}
                />
                <strong>{r.floor}</strong>
              </label>
              {r.spots.length === 0 ? (
                <span className="muted small">
                  {t('Add an elevator, stairs or a door to this floor to make its sign.')}
                </span>
              ) : (
                <DropdownSelect
                  value={r.spotId ?? r.spots[0].id}
                  options={r.spots.map((s) => ({ value: s.id, label: s.name }))}
                  onChange={(id) => setSpot(r.floorId, id)}
                  label={t('Where the {floor} sign goes', { floor: r.floor })}
                  testId={`floor-sign-spot-${r.floor}`}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <SignLanguageField value={lang} onChange={setLang} />
      <fieldset className="sign-sizes">
        <legend>{t('Size')}</legend>
        {SIGN_SIZES.map((s) => (
          <label key={s.key} className="check">
            <input
              type="radio"
              name="floor-sign-size"
              checked={size === s.key}
              onChange={() => setSize(s.key)}
              data-testid={`floor-signs-size-${s.key}`}
            />
            <span>
              <strong>{t(s.label)}</strong>
              <br />
              <span className="muted small">
                {t(s.use)}{' '}
                {t('QR code {inches} in wide, scans from up to about {feet} ft.', {
                  inches: qrInches(s.key, false),
                  feet: scanFeet(qrInches(s.key, false)),
                })}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="hint">
        {t(
          'Print at 100% (“Actual size”), not “Fit to page”. Scan one printed sign with a phone before you put them up.',
        )}
      </p>
    </Dialog>
  );
}
