// The building blocks every customer email is made of, so they all look and read the same
// (Kegan, 2026-12-14): a heading, a greeting by first name, short paragraphs, one black button,
// numbered steps, a grey box for the facts (order, amount due), the same "We are here to help"
// section, and a sign-off from the team. letter() puts them in the shared frame (shell in
// shared.js) with the inbox preview line, and writes the plain-text copy from the same HTML, so
// the two never say different things.
// Words come from src/i18n/customerEmails/ in the customer's language (customerLanguage).

import { esc, shell, button, FONT } from './shared.js';
import { customerLanguage } from '../src/i18n/customerEmails/index.ts';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEL } from '../src/support.ts';

export { customerLanguage, button };

/** The footer under the help section, which already gives the support address and phone. */
export const SITE_FOOTER = '<a href="https://bergeronmaps.com" style="color:#777777;">bergeronmaps.com</a>';

const link = (href, text) => `<a href="${href}" style="color:#0b0b0b;">${text}</a>`;

export const heading = (html) =>
  `<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:bold;">${html}</h1>`;
export const subheading = (html) =>
  `<h2 style="margin:0 0 12px;font-size:17px;line-height:1.4;font-weight:bold;color:#0b0b0b;">${html}</h2>`;
export const para = (html) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;">${html}</p>`;
/** Grey small print, such as the line under a button. */
export const small = (html) => `<p style="margin:12px 0 24px;font-size:14px;line-height:1.5;color:#555555;">${html}</p>`;
export const rule = '<div style="height:1px;background:#e6e6e1;margin:8px 0 24px;line-height:1px;font-size:1px;">&nbsp;</div>';

/** "Hi Pat," from a full name; the language's plain greeting when there is no name. */
export function greeting(words, name) {
  const first = String(name || '').trim().split(/\s+/)[0];
  return para(esc(words.hello(first)));
}

/** Numbered steps as a table, so the numbers line up in every mail app (lists indent differently in each). */
export function steps(items) {
  const rows = items
    .map(
      ([title, detail], i) => `<tr>
<td valign="top" width="32" style="padding:0 0 14px;${FONT}font-size:15px;line-height:1.5;font-weight:bold;color:#0b0b0b;">${i + 1}.</td>
<td valign="top" style="padding:0 0 14px;${FONT}font-size:15px;line-height:1.5;color:#0b0b0b;"><strong>${esc(title)}</strong><br><span style="color:#555555;">${esc(detail)}</span></td>
</tr>`,
    )
    .join('\n');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;">\n${rows}\n</table>`;
}

/**
 * The facts at a glance on a light panel, under an optional title: label on the left, value on the
 * right. Rows with an empty value are left out.
 */
export function summary(title, rows) {
  const body = rows
    .filter(([, value]) => value)
    .map(
      ([label, value]) => `<tr>
<td valign="top" style="padding:6px 12px 6px 0;${FONT}font-size:14px;line-height:1.4;color:#555555;">${esc(label)}</td>
<td valign="top" align="right" style="padding:6px 0;${FONT}font-size:14px;line-height:1.4;color:#0b0b0b;font-weight:bold;">${value}</td>
</tr>`,
    )
    .join('\n');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;background:#f6f6f3;border:1px solid #e6e6e1;">
<tr><td style="padding:16px 20px;">
${title ? `<p style="margin:0 0 6px;${FONT}font-size:15px;line-height:1.4;font-weight:bold;color:#0b0b0b;">${esc(title)}</p>\n` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${body}
</table>
</td></tr></table>`;
}

/** The same help section at the end of every customer email. */
export function help(words) {
  return `${subheading(esc(words.helpHeading))}
${para(words.helpBody(link(`tel:${SUPPORT_TEL}`, SUPPORT_PHONE), link(`mailto:${SUPPORT_EMAIL}`, SUPPORT_EMAIL)))}`;
}

/** A support address link, for sentences that name it ("write to support@…"). */
export const supportLink = () => link(`mailto:${SUPPORT_EMAIL}`, SUPPORT_EMAIL);

/**
 * The plain-text copy of an email, from its HTML: buttons become "label: link", paragraphs and
 * rows become lines, and the inbox preview line and styles are dropped.
 */
export function plainText(html) {
  return html
    .replace(/<div style="display:none[^>]*>[\s\S]*?<\/div>/, '')
    .replace(/<a [^>]*href="(https?:[^"]+)"[^>]*>([^<]+)<\/a>/g, (_, href, label) =>
      label === href ? href : `${label}: ${href}`,
    )
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<\/(p|h1|h2|tr)>/g, '\n\n')
    .replace(/<\/td>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * A whole customer email: `body` (HTML), then the help section and the sign-off (`closing`, such
 * as words.thanks, above the team's name), in the frame. Answers {html, text}.
 */
export function letter(lang, { preview, body, closing }) {
  const w = lang.words;
  const inner = `${body}
${help(w)}
${para(`${esc(closing ?? w.thanks)}<br>${esc(w.team)}`)}`;
  const html = shell(inner, SITE_FOOTER, lang.htmlLang, preview);
  return { html, text: `${plainText(inner)}\n\nbergeronmaps.com` };
}
