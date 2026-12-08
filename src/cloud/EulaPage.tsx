import { useTr } from '../i18n/appText';
import { AppHeader } from '../home/AppHeader';
import { EULA_TEXT } from '../legal/eulaText';
import { EULA_DRAFT, EULA_VERSION } from '../model/eula';

/**
 * The End User License Agreement (#/eula), readable without signing in: the "I agree" screen
 * (EulaGate.tsx) links here. It stays in English, as the attorney wrote it.
 */
export function EulaPage() {
  const t = useTr();
  return (
    <div className="home">
      <AppHeader />
      <main className="home-main legal-doc" lang="en" data-testid="eula-page">
        <h2>{t('End User License Agreement')}</h2>
        <p className="legal-meta">
          {t('Bergeron Maps LLC. Version')} {EULA_VERSION}.
          {EULA_DRAFT && t(' Draft: this text is waiting for our attorney’s final review.')}
        </p>
        {EULA_TEXT.intro.map((p) => (
          <p key={p}>{p}</p>
        ))}
        {EULA_TEXT.sections.map((s) => (
          <section key={s.heading}>
            <h3>{s.heading}</h3>
            {s.paragraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </section>
        ))}
      </main>
    </div>
  );
}
