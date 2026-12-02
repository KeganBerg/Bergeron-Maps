import lessons from './lessons.json';

/**
 * The training lessons of Bergeron Maps University, in the order to watch them. The University is
 * the Training section of the app (cloud/TrainingPage.tsx), for the people who build and manage the
 * maps; the "Watch how" links and the Help menus read the same list. Each video's files are in
 * public/training/ under its slug, so they ship with the app at /app/training/.
 */
export type LessonTopic = 'sign-in' | 'build' | 'trace' | 'publish' | 'team' | 'editor';

export interface Lesson {
  slug: string;
  title: string;
  /** Length of the video, rounded to whole minutes (at least 1). lessons.test.ts checks it against the file. */
  minutes: number;
  /** The parts of the app this lesson teaches; screens pick their links by topic. */
  topics: LessonTopic[];
  summary: string;
  learn: string[];
  /** The quick check after the video: a few plain questions, each with three answers. */
  check: CheckQuestion[];
}

export interface CheckQuestion {
  question: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  /** One sentence shown after answering, so a wrong pick still teaches. */
  why: string;
}

export const LESSONS = lessons as Lesson[];

/** The Training section's route (router.ts), and its common questions. */
export const TRAINING_ROUTE = '/training';
export const QUESTIONS_ROUTE = '/training/questions';

/** The route that plays one lesson. */
export const lessonRoute = (l: Lesson) => `${TRAINING_ROUTE}/${l.slug}`;

/** A link to a lesson that opens in a new tab, so the page someone is working on stays put. */
export const lessonLink = (l: Lesson) => `#${lessonRoute(l)}`;

/** The lesson's files, relative to the app's page, so they work under /app/ and in development. */
export const lessonFiles = (l: Lesson) => ({
  video: `training/${l.slug}.mp4`,
  poster: `training/${l.slug}.png`,
  /** A frame from the middle of the video, cropped above the words on screen, for the course list. */
  thumb: `training/${l.slug}-thumb.jpg`,
  captions: `training/${l.slug}.vtt`,
});

export const findLesson = (slug: string | undefined) => LESSONS.find((l) => l.slug === slug);

/** "2 min", for a link that says how long the video takes. */
export const lessonLength = (l: Lesson) => `${l.minutes} min`;

export function lessonsFor(topic: LessonTopic): Lesson[] {
  return LESSONS.filter((l) => l.topics.includes(topic));
}

/** The first lesson for a topic: the one a "Watch how" link opens. */
export function lessonFor(topic: LessonTopic): Lesson | undefined {
  return lessonsFor(topic)[0];
}

/** Minutes for the whole course, for "Five short videos, about 8 minutes in all". */
export function courseMinutes(): number {
  return LESSONS.reduce((n, l) => n + l.minutes, 0);
}

/**
 * The narration as paragraphs, read from the captions (.vtt): the cue text joined, then split
 * into paragraphs of three sentences, for people who would rather read along or translate it.
 */
export function transcript(vtt: string): string[] {
  const text = vtt
    .split(/\r?\n\r?\n/)
    .slice(1)
    .map((cue) =>
      cue
        .split(/\r?\n/)
        .filter((l) => l && !l.includes('-->') && !/^\d+$/.test(l))
        .join(' '),
    )
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return [];
  // A sentence ends at . ! or ? followed by a space or the end, so "bergeronmaps.com" stays whole.
  const sentences = text.match(/\S.*?(?:[.!?]+["”’]?(?=\s|$)|$)/g) ?? [text];
  const paras: string[] = [];
  for (let i = 0; i < sentences.length; i += 3)
    paras.push(
      sentences
        .slice(i, i + 3)
        .join(' ')
        .trim(),
    );
  return paras;
}
