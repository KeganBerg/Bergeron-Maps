import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emailSubject, emailTemplate, type TemplateKind } from './emailTemplates';
import { EMAILS } from './emails';
import { LANGUAGES } from './languages';

const KINDS: TemplateKind[] = ['magic-link', 'confirm-signup'];
const file = (kind: TemplateKind) => `supabase/email-templates/${kind}.html`;
const SUBJECT = 'supabase/email-templates/subject.txt';

describe('sign-in email templates', () => {
  // UPDATE_EMAILS=1 rewrites the files from src/i18n/emails.ts.
  if (process.env.UPDATE_EMAILS) {
    for (const kind of KINDS) writeFileSync(file(kind), emailTemplate(kind));
    writeFileSync(SUBJECT, `${emailSubject()}\n`);
  }

  it('the files in supabase/email-templates match the words in emails.ts', () => {
    for (const kind of KINDS) expect(readFileSync(file(kind), 'utf8')).toBe(emailTemplate(kind));
    expect(readFileSync(SUBJECT, 'utf8')).toBe(`${emailSubject()}\n`);
  });

  it('has a block for every language, English last, with the link, the code and the support address', () => {
    for (const kind of KINDS) {
      const t = emailTemplate(kind);
      for (const l of LANGUAGES.filter((x) => x.code !== 'en')) expect(t).toContain(`eq $l "${l.code}"`);
      expect(t.lastIndexOf('{{ else }}')).toBeLessThan(
        t.indexOf(EMAILS.en.signIn.button + '</a>', t.lastIndexOf('{{ else }}')),
      );
      expect(t.match(/\{\{ \.Token \}\}/g)).toHaveLength(LANGUAGES.length);
      expect(t.match(/\{\{ \.TokenHash \}\}/g)).toHaveLength(LANGUAGES.length);
      expect(t.match(/support@bergeronmaps\.com<\/a>/g)).toHaveLength(LANGUAGES.length);
      expect(t).not.toContain('gmail');
    }
  });
});
