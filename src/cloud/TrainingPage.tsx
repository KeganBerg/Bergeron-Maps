import { useTr } from '../i18n/appText';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AppHeader } from '../home/AppHeader';
import {
  COURSES,
  courseLessons,
  courseMinutes,
  courseRoute,
  findLesson,
  lessonFiles,
  lessonLength,
  lessonRoute,
  type CourseKey,
} from '../model/lessons';
import { EMPLOYEE_QUESTIONS, QUESTIONS } from '../model/questions';
import { doneCount, finishedOn, nextLesson } from '../model/trainingProgress';
import { Icon } from '../ui/icons';
import { Certificate } from './TrainingCertificate';
import { CourseProgress, GetHelp, LessonView } from './TrainingLesson';
import { useTrainingProgress } from './trainingStore';

/**
 * Training: Bergeron Maps University inside the app. There are two courses (model/lessons.ts): one for
 * the people who build and manage maps, at #/training, and one for employees, at #/training/employees.
 * Employees can only view maps, so they get only their course; managers get theirs and can open the
 * employees' one to see what their team learns. A course page leads with where someone left off (or their
 * certificate once they finish), then its videos in order with a check on each one done. One lesson plays
 * at #/training/<slug> with a quick check after it (TrainingLesson.tsx). #/training/questions scrolls to
 * the common questions. Progress is saved on the person's own sign-in (trainingStore.ts).
 */
export function TrainingPage({
  nav,
  account,
  part,
  email = '',
  company = '',
  own = 'managers',
}: {
  nav?: ReactNode;
  account?: ReactNode;
  part?: string;
  email?: string;
  company?: string;
  /** The person's own course: employees see only theirs. */
  own?: CourseKey;
}) {
  const t = useTr();
  const found = findLesson(part);
  // A manager's video is not shown to employees, even from an old link: they get their own course.
  const lesson = found && (own === 'managers' || found.course === own) ? found : undefined;
  const course: CourseKey = own === 'employees' || part === 'employees' ? 'employees' : 'managers';
  // The course fades in when a manager switches tabs, not when the page first opens (the page itself fades in then).
  const [first] = useState(course);
  const switched = useRef(false);
  if (course !== first) switched.current = true;
  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className="home-main training" data-testid="training-page">
        <div className="page-head">
          <h2>{t('Bergeron Maps University')}</h2>
        </div>
        {own === 'managers' && !lesson && <CourseTabs current={course} />}
        {lesson ? (
          <LessonView key={lesson.slug} lesson={lesson} />
        ) : (
          <Course
            key={course}
            switched={switched.current}
            course={course}
            questions={part === 'questions'}
            email={email}
            company={company}
            forTeam={own === 'managers' && course === 'employees'}
          />
        )}
      </main>
    </div>
  );
}

/** For managers: their own course and the employees' one, so they know what their team learns. */
function CourseTabs({ current }: { current: CourseKey }) {
  const t = useTr();
  // One underline that slides from tab to tab: measured before paint, so it never jumps on first show.
  const navRef = useRef<HTMLElement>(null);
  const [line, setLine] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const on = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (on) setLine({ x: on.offsetLeft, w: on.offsetWidth });
  }, [current]);
  return (
    <nav ref={navRef} className="course-tabs" aria-label={t('Courses')}>
      {line && (
        <span
          className="course-tabs-line"
          aria-hidden="true"
          style={{ width: line.w, transform: `translateX(${line.x}px)` }}
        />
      )}
      {(['managers', 'employees'] as const).map((c) => (
        <a
          key={c}
          href={`#${courseRoute(c)}`}
          aria-current={c === current ? 'page' : undefined}
          data-testid={`course-tab-${c}`}
        >
          {t(COURSES[c].title)}
        </a>
      ))}
    </nav>
  );
}

function Course({
  course,
  questions,
  email,
  company,
  forTeam,
  switched,
}: {
  course: CourseKey;
  questions: boolean;
  email: string;
  company: string;
  /** A manager looking at the employees' course: it says so, and the certificate is still theirs to earn. */
  forTeam: boolean;
  /** Shown after switching tabs, so it fades in instead of cutting. */
  switched: boolean;
}) {
  const t = useTr();
  const lessons = courseLessons(course);
  const progress = useTrainingProgress();
  const questionsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (questions) questionsRef.current?.scrollIntoView({ block: 'start' });
  }, [questions]);
  const next = nextLesson(progress, lessons);
  const finished = finishedOn(progress, lessons);
  const done = doneCount(progress, lessons);
  return (
    <div className={switched ? 'course-view switched' : 'course-view'}>
      {finished ? (
        <Certificate email={email} company={company} day={finished} course={course} />
      ) : (
        next && (
          <section className="course-next" aria-labelledby="course-next-title" data-testid="training-next">
            <a className="course-next-picture" href={`#${lessonRoute(next)}`} tabIndex={-1} aria-hidden="true">
              <img src={lessonFiles(next).thumb} alt="" width={960} height={540} />
              <span className="play-badge">
                <Icon name="play" size={22} />
              </span>
            </a>
            <div className="course-next-text">
              <h3 id="course-next-title" className="course-next-title">
                {t(next.title)}
              </h3>
              <p className="course-next-meta">
                {t('Video {n} of {total}, {length}', {
                  n: lessons.indexOf(next) + 1,
                  total: lessons.length,
                  length: lessonLength(next),
                })}
              </p>
              <p className="course-next-summary">{t(next.summary)}</p>
              <CourseProgress progress={progress} lessons={lessons} />
              <a className="btn primary" href={`#${lessonRoute(next)}`} data-testid="training-start">
                <Icon name="play" size={16} />
                {done === 0 ? t('Start the course') : t('Continue the course')}
              </a>
            </div>
          </section>
        )
      )}

      <section className="course" aria-labelledby="course-title">
        <div className="course-head">
          <h3 id="course-title">{t('The course')}</h3>
          <p className="muted">
            {t('{n} short videos, about {minutes} minutes in all, each with a quick check.', {
              n: lessons.length,
              minutes: courseMinutes(course),
            })}{' '}
            {course === 'managers'
              ? t('Watch them in order, from signing in to getting your team on the map.')
              : t('Watch them in order, from joining your site to getting directions on your phone.')}
          </p>
          {forTeam && (
            <p className="muted" data-testid="course-for-team">
              {t('This is the course your employees see when they open Training.')}
            </p>
          )}
        </div>
        <ol className="course-list">
          {lessons.map((l, i) => {
            const isDone = !!progress.done[l.slug];
            const right = progress.checks[l.slug];
            return (
              <li key={l.slug} className={isDone ? 'done' : l === next ? 'next' : undefined}>
                {/* The path through the course: a number, a check once watched, a ring on the one up next. */}
                <span
                  className="course-step"
                  role="img"
                  aria-label={isDone ? t('Video {n}, watched', { n: i + 1 }) : t('Video {n}', { n: i + 1 })}
                >
                  {isDone ? <Icon name="check" size={18} /> : i + 1}
                </span>
                <a className="course-row" href={`#${lessonRoute(l)}`} data-testid={`training-${l.slug}`}>
                  <span className="course-thumb">
                    <img src={lessonFiles(l).thumb} alt="" width={960} height={540} loading="lazy" />
                    <span className="course-length">{lessonLength(l)}</span>
                  </span>
                  <span className="course-row-text">
                    <strong>{t(l.title)}</strong>
                    <span className="muted">{t(l.summary)}</span>
                  </span>
                  {right !== undefined && (
                    <span className="course-score small">
                      {t('{right} of {total} right', { right, total: l.check.length })}
                    </span>
                  )}
                </a>
              </li>
            );
          })}
        </ol>
      </section>

      <section ref={questionsRef} className="training-questions" aria-labelledby="questions-title">
        <h3 id="questions-title">{t('Common questions')}</h3>
        <div className="question-groups">
          {(course === 'managers' ? QUESTIONS : EMPLOYEE_QUESTIONS).map(([group, items]) => (
            <div key={group}>
              <h4>{t(group)}</h4>
              {items.map(([q, a]) => (
                <details key={q} className="question">
                  <summary>{t(q)}</summary>
                  <p>{t(a)}</p>
                </details>
              ))}
            </div>
          ))}
        </div>
      </section>
      <GetHelp course={course} />
    </div>
  );
}
