/**
 * The End User License Agreement everyone who signs in agrees to once (src/cloud/EulaGate.tsx).
 *
 * Change EULA_VERSION whenever the text in src/legal/eulaText.ts changes in a way people must agree
 * to again: everyone is asked again the next time they open the app, as the EULA's section 11.6 says.
 * The version is the date of the text, the same way TERMS_VERSION names the Terms of Use.
 */
export const EULA_VERSION = '2026-12-07';

/** The attorney has not signed off on the text yet: the page says it is a draft (Kegan, 2026-12-07). */
export const EULA_DRAFT = true;

/** The device's time zone name, kept with the acceptance so its time can be read as the person saw it. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown';
  } catch {
    return 'unknown';
  }
}

/** Whether this person still has to agree: they have no record for the current version. */
export const needsToAgree = (acceptedVersions: readonly string[], current = EULA_VERSION): boolean =>
  !acceptedVersions.includes(current);
