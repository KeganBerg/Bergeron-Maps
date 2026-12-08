import { tr } from '../i18n/appText';
import lessons from './lessons.json';

/**
 * The training lessons of Bergeron Maps University, in the order to watch them. The University is
 * the Training section of the app (cloud/TrainingPage.tsx). It has two courses: one for the people
 * who build and manage the maps, and one for employees, who can only view the map (find a space, get
 * directions, join and leave sites). The "Watch how" links and the Help menus read the managers' course.
 * Each video's files are in public/training/ under its slug, so they ship with the app at /app/training/.
 */
export type LessonTopic =
  | 'sign-in'
  | 'build'
  | 'trace'
  | 'publish'
  | 'team'
  | 'editor'
  | 'join'
  | 'view'
  | 'directions';

/** Who a course is for. Employees see only theirs; managers see theirs and can open the employees' one. */
export type CourseKey = 'managers' | 'employees';

export interface Course {
  key: CourseKey;
  title: string;
  /** The line on the certificate after the person's name. */
  certificate: string;
}

export const COURSES: Record<CourseKey, Course> = {
  managers: {
    key: 'managers',
    title: 'Managers course',
    certificate: 'building, publishing and sharing parking maps',
  },
  employees: {
    key: 'employees',
    title: 'Employees course',
    certificate: 'finding spaces, getting directions and using the map',
  },
};

export interface Lesson {
  slug: string;
  course: CourseKey;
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

/** Every lesson of both courses. Pages pick one course with courseLessons(). */
export const LESSONS = lessons as Lesson[];

/** One course's lessons, in order. */
export const courseLessons = (c: CourseKey) => LESSONS.filter((l) => l.course === c);

/** The course for a person: employees can only view maps, so they get the employees' course. */
export const courseFor = (canEdit: boolean): CourseKey => (canEdit ? 'managers' : 'employees');

/** The Training section's route (router.ts), and its common questions. */
export const TRAINING_ROUTE = '/training';
export const QUESTIONS_ROUTE = '/training/questions';

/** The route of a course's page. The managers' course is the Training page itself. */
export const courseRoute = (c: CourseKey) => (c === 'employees' ? `${TRAINING_ROUTE}/employees` : TRAINING_ROUTE);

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
export const lessonLength = (l: Lesson) => tr('{n} min', { n: l.minutes });

export function lessonsFor(topic: LessonTopic): Lesson[] {
  return LESSONS.filter((l) => l.topics.includes(topic));
}

/** The first lesson for a topic: the one a "Watch how" link opens. */
export function lessonFor(topic: LessonTopic): Lesson | undefined {
  return lessonsFor(topic)[0];
}

/** Minutes for a whole course, for "Six short videos, about 8 minutes in all". */
export function courseMinutes(c: CourseKey = 'managers'): number {
  return courseLessons(c).reduce((n, l) => n + l.minutes, 0);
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
