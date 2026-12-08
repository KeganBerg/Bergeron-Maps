import { useTr } from '../i18n/appText';
import { T } from '../i18n/T';
import { useState } from 'react';
import { gettingStartedSteps, mapToOpen, showGettingStarted, signPrinted } from '../model/gettingStarted';
import { navigate } from '../router';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEL } from '../support';
import { Icon } from '../ui/icons';
import { WatchHow } from './WatchHow';

const HIDDEN_KEY = 'bm-getting-started-hidden';

/**
 * The account lead's checklist on the home page after buying online: add the site, build a
 * map, publish it, print QR signs, give the team access. Each step links to where it's done, and
 * the help line says how to reach us. It goes away once every step is done, or when hidden.
 */
export function GettingStarted({
  sites,
  maps,
  people,
  onBuild,
  onSigns,
}: {
  sites: string[];
  maps: { id: string; publishedAt?: string | null }[];
  people: number | null;
  onBuild: () => void;
  /** Opens the QR signs window for a live map (the same one as its card's QR signs button). */
  onSigns: (mapId: string) => void;
}) {
  const t = useTr();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const steps = gettingStartedSteps({ sites, maps, signPrinted: signPrinted(), people });
  const signMap = mapToOpen(maps);
  if (!showGettingStarted(steps, hidden)) return null;
  const hide = () => {
    try {
      localStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      /* hidden for this visit */
    }
    setHidden(true);
  };
  const action = (key: string) =>
    key === 'name' ? (
      <button className="btn small" onClick={() => navigate('/team')}>
        {t('Sites & people')}
      </button>
    ) : key === 'map' ? (
      <button className="btn small primary" onClick={onBuild}>
        {t('Build a map')}
      </button>
    ) : key === 'sign' && signMap?.publishedAt ? (
      <button className="btn small" onClick={() => onSigns(signMap.id)}>
        {t('QR signs')}
      </button>
    ) : key === 'sign' && signMap ? (
      <button className="btn small" onClick={() => navigate(`/edit/${signMap.id}`)}>
        {t('Open map')}
      </button>
    ) : key === 'team' ? (
      <button className="btn small" onClick={() => navigate('/team')}>
        {t('Give access')}
      </button>
    ) : null;
  return (
    <section className="getting-started" aria-labelledby="gs-title" data-testid="getting-started">
      <div className="gs-head">
        <h3 id="gs-title">{t('Getting started')}</h3>
        <button className="link small" onClick={hide}>
          {t('Hide')}
        </button>
      </div>
      <ol className="gs-steps">
        {steps.map((s, i) => (
          <li key={s.key} className={s.done ? 'done' : ''} data-testid={`gs-${s.key}`}>
            <span className="gs-num" aria-hidden="true">
              {s.done ? <Icon name="check" size={14} /> : i + 1}
            </span>
            <span className="gs-text">
              <strong>{t(s.label)}</strong>
              <span className="muted small">{t(s.hint)}</span>
            </span>
            {!s.done && <WatchHow topic={s.lesson} />}
            {!s.done && action(s.key)}
            {s.done && <span className="sr-only">{t('Done')}</span>}
          </li>
        ))}
      </ol>
      <p className="muted small gs-help">
        <T
          text="Need a hand? Call {phone} or email {email} and we’ll walk you through it."
          phone={<a href={`tel:${SUPPORT_TEL}`}>{SUPPORT_PHONE}</a>}
          email={<a href={`mailto:${SUPPORT_EMAIL}?subject=Help%20setting%20up%20Bergeron%20Maps`}>{SUPPORT_EMAIL}</a>}
        />
      </p>
    </section>
  );
}
