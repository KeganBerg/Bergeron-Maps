import lessons from './lessons.json';

/**
 * The training lessons of Bergeron Maps University, in the order to watch them. One list for the
 * app and the site: the "Watch how" links, the Help menus and bergeronmaps.com/university/
 * (scripts/site-university.mjs) all read lessons.json, so a new video is added there once.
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
}

export const LESSONS = lessons as Lesson[];

/** The hub page: every video, the common questions and how to get help. Opened in a new tab. */
export const UNIVERSITY_URL = '/university/';
export const QUESTIONS_URL = '/university/#questions';

export const lessonUrl = (l: Lesson) => `${UNIVERSITY_URL}${l.slug}/`;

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
