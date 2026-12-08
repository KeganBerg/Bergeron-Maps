import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { ownPrefix } from './assetNames';
import { EMPLOYEE_QUESTIONS, QUESTIONS } from '../model/questions';
import { COURSES } from '../model/lessons';
import { ASSET_CATEGORIES, ASSET_GROUPS, ASSETS } from '../assets/library';

/**
 * Finds every English sentence the app translates (Node only: used by
 * appText.test.ts and scripts/app-text-missing.ts, never by the app).
 *
 * A sentence counts when it is written as a plain string in:
 * - t('…'), tr('…'), msg('…'): the first argument;
 * - t.n(n, '…', '…'), tn(n, '…', '…'): the two forms;
 * - <T text="…" />;
 * plus the text of the training lessons (src/model/lessons.json), the common
 * questions (src/model/questions.ts), and the Add
 * panel's groups, categories and notes (src/assets). Symbol names have their
 * own files, src/i18n/symbols/<lang>.ts. The database's own messages (raise
 * exception in supabase/migrations, without a % in them) are found too: friendly()
 * shows them translated.
 */
const SKIP = /\.test\.tsx?$|^src\/i18n\/(appText|findAppText)\.ts$/;

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(n) && !SKIP.test(p) ? [p] : [];
  });

const literal = (n: ts.Node | undefined) =>
  n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : undefined;

function fromCode(file: string, found: Map<string, string>) {
  const text = readFileSync(file, 'utf8');
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const add = (s: string | undefined) => s !== undefined && !found.has(s) && found.set(s, file);
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n)) {
      const callee = n.expression.getText(source);
      if (callee === 't' || callee === 'tr' || callee === 'msg') add(literal(n.arguments[0]));
      if (callee === 't.n' || callee === 'tn') {
        add(literal(n.arguments[1]));
        add(literal(n.arguments[2]));
      }
    }
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText(source) === 'T') {
      for (const a of n.attributes.properties) {
        if (ts.isJsxAttribute(a) && a.name.getText(source) === 'text') add(a.initializer && literal(a.initializer));
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
}

interface LessonText {
  title: string;
  summary: string;
  learn: string[];
  check: { question: string; options: string[]; why: string }[];
}

/** The words of each lesson that people read. */
export const lessonSentences = (lessons: LessonText[]) =>
  lessons.flatMap((l) => [
    l.title,
    l.summary,
    ...l.learn,
    ...l.check.flatMap((c) => [c.question, ...c.options, c.why]),
  ]);

/** Words worth translating: real words, not "A12" or "P1", and not the arrow sign (drawn as a sign). */
const sampleWords = (s: string) => /[A-Za-z]{2,}/.test(s) && !/^[A-Z]+\d+$/.test(s) && !s.includes('\u2192');

/** Every sentence, mapped to the first file it was found in. */
export function findAppText(root = '.'): Map<string, string> {
  const found = new Map<string, string>();
  for (const f of walk(join(root, 'src'))) fromCode(f, found);
  const lessons = JSON.parse(readFileSync(join(root, 'src/model/lessons.json'), 'utf8')) as LessonText[];
  for (const s of lessonSentences(lessons)) if (!found.has(s)) found.set(s, 'src/model/lessons.json');
  const library = [
    ...ASSET_GROUPS.map((g) => g.name),
    ...ASSET_CATEGORIES,
    ...ASSETS.flatMap((a) => [a.note ?? [], ownPrefix(a) ? a.namePrefix : []].flat()),
    // Sample words an object or text style puts on the map ("Service", "ENTRANCE"), placed in the reader's language.
    ...ASSETS.flatMap((a) => [a.label ?? '', a.text?.text ?? '']).filter(sampleWords),
  ];
  for (const s of library) if (!found.has(s)) found.set(s, 'src/assets/defs.ts');
  const training = [
    ...[...QUESTIONS, ...EMPLOYEE_QUESTIONS].flatMap(([group, items]) => [group, ...items.flat()]),
    ...Object.values(COURSES).flatMap((c) => [c.title, c.certificate]),
  ];
  for (const s of training) if (!found.has(s)) found.set(s, 'src/model/questions.ts');
  const migrations = join(root, 'supabase/migrations');
  for (const f of readdirSync(migrations).sort()) {
    const sql = readFileSync(join(migrations, f), 'utf8');
    for (const m of sql.matchAll(/raise exception '((?:[^']|'')*)'/gi)) {
      const s = m[1].replace(/''/g, "'");
      if (!s.includes('%') && /[a-z]/.test(s) && !found.has(s)) found.set(s, `supabase/migrations/${f}`);
    }
  }
  return found;
}
