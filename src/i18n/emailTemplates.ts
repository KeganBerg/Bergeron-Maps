import { EMAILS, type EmailWords } from './emails';
import { LANGUAGES, type LanguageCode } from './languages';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEL } from '../support';
import { CUSTOMER_EMAILS } from './customerEmails';

/**
 * Supabase's sign-in email templates (supabase/email-templates/), one block per language.
 *
 * Supabase fills them in with Go templates. `.Data` is the person's user metadata, where the app
 * keeps the language they use (`lang`: set on their first sign-in by SignInPage, kept up to date
 * by useRememberLanguage). The template picks the block for that language, and English when there
 * is none. `with` guards each step, so a person without metadata gets English rather than an error.
 *
 * The files are generated: change the words in src/i18n/emails.ts, run
 * `UPDATE_EMAILS=1 npx vitest run src/i18n/emailTemplates.test.ts`, then paste both files into Supabase,
 * Authentication, Email Templates (docs/EMAIL.md). The subject stays English ("Sign in to Bergeron
 * Maps"): Supabase allows 255 characters there, too few for one subject per language.
 */

export type TemplateKind = 'magic-link' | 'confirm-signup';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The language code from the person's metadata, or "en". */
const PICK = '{{ $l := "en" }}{{ with .Data }}{{ with .lang }}{{ $l = . }}{{ end }}{{ end }}';

/** One Go `if` over every language but English, with English last as the fallback. */
function perLanguage(block: (w: EmailWords, code: LanguageCode) => string): string {
  const others = LANGUAGES.filter((l) => l.code !== 'en');
  const branches = others.map(
    (l, i) => `{{ ${i ? 'else if' : 'if'} eq $l "${l.code}" }}${block(EMAILS[l.code], l.code)}`,
  );
  return `${PICK}${branches.join('')}{{ else }}${block(EMAILS.en, 'en')}{{ end }}`;
}

function page(w: EmailWords, code: LanguageCode, kind: TemplateKind): string {
  const s = w.signIn;
  const lang = LANGUAGES.find((l) => l.code === code)!.htmlLang;
  // The same help section and sign-off as every other customer email (worker/emailParts.js).
  const c = CUSTOMER_EMAILS[code];
  const help = c.helpNoReply(
    `<a href="tel:${SUPPORT_TEL}" style="color:#0b0b0b;">${SUPPORT_PHONE}</a>`,
    `<a href="mailto:${SUPPORT_EMAIL}" style="color:#0b0b0b;">${SUPPORT_EMAIL}</a>`,
  );
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${esc(s.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f2f2ef;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(s.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f2ef;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border:1px solid #dcdcd6;">
<tr><td style="padding:24px 28px;background:#0b0b0b;">
<img src="https://bergeronmaps.com/img/email/lockup.png" width="331" height="40" alt="Bergeron Maps" style="display:block;border:0;">
</td></tr>
<tr><td style="padding:28px 28px 8px;font-family:Arial,Helvetica,sans-serif;color:#0b0b0b;">
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:bold;">${esc(s.subject)}</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#333333;">${esc(kind === 'magic-link' ? s.body : s.welcome)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="#0b0b0b" style="background:#0b0b0b;">
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=email" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">${esc(s.button)}</a>
</td></tr></table>
<p style="margin:24px 0 6px;font-size:15px;line-height:1.5;color:#333333;">${esc(s.orCode)}</p>
<p style="margin:0 0 20px;font-family:Arial,Helvetica,sans-serif;font-size:28px;font-weight:bold;letter-spacing:4px;color:#0b0b0b;">{{ .Token }}</p>
<p style="margin:0 0 24px;font-size:14px;line-height:1.5;color:#555555;">${esc(kind === 'magic-link' ? s.ignore : s.ignoreNew)}</p>
<h2 style="margin:0 0 12px;font-size:17px;line-height:1.4;font-weight:bold;color:#0b0b0b;">${esc(c.helpHeading)}</h2>
<p style="margin:0 0 16px;font-size:16px;line-height:1.5;">${help}</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.5;">${esc(c.thanks)}<br>${esc(c.team)}</p>
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #e6e6e1;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#777777;">
<a href="https://bergeronmaps.com" style="color:#777777;">bergeronmaps.com</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

/** The whole template file for Supabase's Magic Link or Confirm signup email. */
export const emailTemplate = (kind: TemplateKind) =>
  `<!-- Generated from src/i18n/emails.ts by src/i18n/emailTemplates.ts. Don't edit by hand. -->\n${perLanguage(
    (w, code) => page(w, code, kind),
  )}`;
