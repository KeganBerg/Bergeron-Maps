import type { CheckQuestion, Lesson } from './lessons';

/**
 * How far someone is through Bergeron Maps University: the day they finished each video, and how many
 * quick check answers they got right. It is saved on their own sign-in (Supabase user metadata, under
 * `training`), so it follows them to any device with no table of its own (cloud/trainingStore.ts).
 */
export interface TrainingProgress {
  /** Lesson slug to the day the video was watched to the end (YYYY-MM-DD). */
  done: Record<string, string>;
  /** Lesson slug to the number of quick check answers right on the last try. */
  checks: Record<string, number>;
  /** The name to print on the certificate, as they typed it. */
  name?: string;
}

export const emptyProgress = (): TrainingProgress => ({ done: {}, checks: {} });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const NAME_MAX = 80;

/** Reads saved progress, keeping only well-formed entries, so a bad or old value never breaks the page. */
export function readProgress(saved: unknown): TrainingProgress {
  const p = emptyProgress();
  if (!saved || typeof saved !== 'object') return p;
  const { done, checks, name } = saved as Partial<Record<keyof TrainingProgress, unknown>>;
  if (typeof name === 'string' && name.trim()) p.name = name.trim().slice(0, NAME_MAX);
  if (done && typeof done === 'object')
    for (const [slug, day] of Object.entries(done)) if (typeof day === 'string' && DAY.test(day)) p.done[slug] = day;
  if (checks && typeof checks === 'object')
    for (const [slug, n] of Object.entries(checks))
      if (typeof n === 'number' && Number.isInteger(n) && n >= 0) p.checks[slug] = n;
  return p;
}

/** The local day, as saved (YYYY-MM-DD). */
export const today = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** Marks a video as watched. The first day it was finished is kept when it is watched again. */
export function markDone(p: TrainingProgress, slug: string, day = today()): TrainingProgress {
  return p.done[slug] ? p : { ...p, done: { ...p.done, [slug]: day } };
}

/** Saves a quick check result. Finishing the check also counts the video as done. */
export function recordCheck(p: TrainingProgress, slug: string, right: number, day = today()): TrainingProgress {
  const next = markDone(p, slug, day);
  return { ...next, checks: { ...next.checks, [slug]: right } };
}

export const doneCount = (p: TrainingProgress, lessons: Lesson[]) => lessons.filter((l) => p.done[l.slug]).length;

/** Videos not yet finished: the red count on Training in the side bar (ui/Workspace.tsx). */
export const lessonsLeft = (p: TrainingProgress, lessons: Lesson[]) => lessons.length - doneCount(p, lessons);

/** The video to watch next: the first one in course order not yet finished, or none when all are. */
export const nextLesson = (p: TrainingProgress, lessons: Lesson[]) => lessons.find((l) => !p.done[l.slug]);

/** The day the whole course was finished (the last video's day), or null while any video is left. */
export function finishedOn(p: TrainingProgress, lessons: Lesson[]): string | null {
  if (lessons.length === 0 || lessons.some((l) => !p.done[l.slug])) return null;
  return lessons.map((l) => p.done[l.slug]).sort()[lessons.length - 1];
}

/** How many answers are right. `answers` holds the picked option for each question, or null when skipped. */
export function scoreCheck(questions: CheckQuestion[], answers: (number | null)[]): number {
  return questions.filter((q, i) => answers[i] === q.answer).length;
}

/** "December 2, 2026", for the certificate. */
export function longDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}
