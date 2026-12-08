import { T } from '../i18n/T';
import { useTr } from '../i18n/appText';
import { useEffect, useRef, useState } from 'react';
import {
  courseLessons,
  courseRoute,
  lessonFiles,
  lessonLength,
  lessonRoute,
  transcript,
  type CourseKey,
  type Lesson,
} from '../model/lessons';
import {
  doneCount,
  finishedOn,
  markDone,
  recordCheck,
  scoreCheck,
  type TrainingProgress,
} from '../model/trainingProgress';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEL } from '../support';
import { Icon } from '../ui/icons';
import { saveProgress, useTrainingProgress } from './trainingStore';

/** A video counts as watched once this much of it has played, so skipping the last seconds still counts. */
const WATCHED = 0.9;

/**
 * One lesson of Bergeron Maps University: the video, then a short quick check, then the next video.
 * Beside it, the whole course with a check on each video done, so the way through is always in view.
 */
export function LessonView({ lesson }: { lesson: Lesson }) {
  const t = useTr();
  const progress = useTrainingProgress();
  // The way through is the lesson's own course: a manager's videos never lead into the employees' ones.
  const lessons = courseLessons(lesson.course);
  const index = lessons.indexOf(lesson);
  const next = lessons[index + 1];
  const files = lessonFiles(lesson);
  const words = useTranscript(files.captions);
  const [ended, setEnded] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const checkRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  // When the course list is taller than the video it scrolls; keep this video's row in view without moving the page.
  useEffect(() => {
    const list = listRef.current;
    const on = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (list && on && list.scrollHeight > list.clientHeight)
      list.scrollTop +=
        on.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - on.offsetHeight) / 2;
  }, [lesson.slug]);
  const done = !!progress.done[lesson.slug];

  const watched = () => {
    if (!done) saveProgress(markDone(progress, lesson.slug));
  };
  const replay = () => {
    setEnded(false);
    const v = videoRef.current;
    if (v) {
      v.currentTime = 0;
      void v.play().catch(() => undefined);
    }
  };

  return (
    // The parts sit straight in the grid, so the course beside the video can line up with its top and bottom.
    <article className="lesson-layout" data-testid="lesson-view">
      <header className="lesson-head">
        <h3>{t(lesson.title)}</h3>
        <p className="lesson-meta muted">
          {t('Video {n} of {total}, {length}', { n: index + 1, total: lessons.length, length: lessonLength(lesson) })}
        </p>
      </header>
      <div className="lesson-player">
        {/* The words are burned into the picture, so the video needs no separate captions track. */}
        <video
          ref={videoRef}
          className="lesson-video"
          controls
          preload="metadata"
          poster={files.thumb}
          src={files.video}
          onPlay={() => setEnded(false)}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (v.duration && v.currentTime / v.duration >= WATCHED) watched();
          }}
          onEnded={() => {
            watched();
            setEnded(true);
          }}
        />
        {ended && (
          <div className="lesson-end" data-testid="lesson-end">
            <span className="done-mark big" aria-hidden="true">
              <Icon name="check" size={22} />
            </span>
            <p className="lesson-end-title">{t('Video done')}</p>
            <div className="lesson-end-actions">
              <button
                className="btn primary"
                onClick={() => checkRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              >
                {t('Take the quick check')}
              </button>
              <button className="btn" onClick={replay}>
                {t('Watch again')}
              </button>
            </div>
            {next && (
              <a className="lesson-end-next" href={`#${lessonRoute(next)}`}>
                {t('Up next: {title}', { title: next.title })}
              </a>
            )}
          </div>
        )}
      </div>
      <div className="lesson-body">
        <section className="lesson-learn">
          <h4>{t('In this video')}</h4>
          <ul>
            {lesson.learn.map((l) => (
              <li key={l}>{t(l)}</li>
            ))}
          </ul>
        </section>
        <QuickCheck key={lesson.slug} lesson={lesson} next={next} progress={progress} sectionRef={checkRef} />
        {words.length > 0 && (
          <details className="lesson-words">
            <summary>{t('Read what the video says')}</summary>
            <p className="muted small">{t('Read along, or use your browser to translate this page.')}</p>
            {/* What the voice says, in English like the video. */}
            {words.map((p) => (
              <p key={p} lang="en">
                {p}
              </p>
            ))}
          </details>
        )}
      </div>
      <aside className="lesson-course" aria-labelledby="lesson-course-title">
        <div className="lesson-course-head">
          <h4 id="lesson-course-title">{t('The course')}</h4>
          <a className="small" href={`#${courseRoute(lesson.course)}`} data-testid="lesson-all-videos">
            {t('All videos')}
          </a>
        </div>
        <CourseProgress progress={progress} lessons={lessons} />
        <ol ref={listRef}>
          {lessons.map((l, i) => (
            <li key={l.slug}>
              <a
                href={`#${lessonRoute(l)}`}
                aria-current={l === lesson ? 'page' : undefined}
                className={progress.done[l.slug] ? 'done' : undefined}
              >
                <span className="step-mark" aria-hidden="true">
                  {progress.done[l.slug] ? <Icon name="check" size={14} /> : i + 1}
                </span>
                <span className="step-title">{t(l.title)}</span>
                <span className="muted small">{lessonLength(l)}</span>
              </a>
            </li>
          ))}
        </ol>
      </aside>
      <GetHelp course={lesson.course} />
    </article>
  );
}

/** A few questions after the video. Each answer shows at once whether it was right, and why. */
function QuickCheck({
  lesson,
  next,
  progress,
  sectionRef,
}: {
  lesson: Lesson;
  next?: Lesson;
  progress: TrainingProgress;
  sectionRef: React.RefObject<HTMLElement>;
}) {
  const t = useTr();
  const [answers, setAnswers] = useState<(number | null)[]>(() => lesson.check.map(() => null));
  const complete = answers.every((a) => a !== null);
  const right = scoreCheck(lesson.check, answers);

  const pick = (qi: number, oi: number) => {
    const nextAnswers = answers.map((a, i) => (i === qi ? oi : a));
    setAnswers(nextAnswers);
    if (nextAnswers.every((a) => a !== null))
      saveProgress(recordCheck(progress, lesson.slug, scoreCheck(lesson.check, nextAnswers)));
  };
  const courseDone =
    complete && !next && finishedOn(recordCheck(progress, lesson.slug, right), courseLessons(lesson.course));

  return (
    <section ref={sectionRef} className="quick-check" aria-labelledby="quick-check-title" data-testid="quick-check">
      <h4 id="quick-check-title">{t('Quick check')}</h4>
      <p className="muted">
        {t('{length} questions about this video. Pick an answer to see if it’s right.', {
          length: lesson.check.length,
        })}
      </p>
      {lesson.check.map((q, qi) => {
        const picked = answers[qi];
        return (
          <fieldset key={q.question} className="check-question">
            <legend>
              {qi + 1}. {t(q.question)}
            </legend>
            <div className="check-options">
              {q.options.map((o, oi) => {
                const state = picked === null ? '' : oi === q.answer ? 'right' : oi === picked ? 'wrong' : 'other';
                return (
                  <button
                    key={o}
                    type="button"
                    className={`check-option ${state}`}
                    aria-pressed={picked === oi}
                    disabled={picked !== null}
                    onClick={() => pick(qi, oi)}
                  >
                    <span className="check-dot" aria-hidden="true">
                      {state === 'right' && <Icon name="check" size={14} />}
                      {state === 'wrong' && <Icon name="close" size={14} />}
                    </span>
                    {t(o)}
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <p className={`check-why ${picked === q.answer ? 'right' : 'wrong'}`} role="status">
                <strong>{picked === q.answer ? t('Right.') : t('Not quite.')}</strong> {t(q.why)}
              </p>
            )}
          </fieldset>
        );
      })}
      {complete && (
        <div className="check-result" data-testid="check-result">
          <p>
            <strong>{t('You got {right} of {length} right.', { right, length: lesson.check.length })}</strong>{' '}
            {right === lesson.check.length ? t('Well done.') : t('The answers above show what to remember.')}
          </p>
          <div className="lesson-steps">
            {next ? (
              <a className="btn primary" href={`#${lessonRoute(next)}`} data-testid="lesson-next">
                {t('Next video: {title}', { title: t(next.title) })}
              </a>
            ) : (
              <a className="btn primary" href={`#${courseRoute(lesson.course)}`} data-testid="lesson-next">
                {courseDone ? t('See your certificate') : t('Back to the course')}
              </a>
            )}
            <button className="btn" onClick={() => setAnswers(lesson.check.map(() => null))}>
              {t('Try again')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** One segment per video of a course, filled for each one watched, with "3 of 6 videos done" under it. */
export function CourseProgress({ progress, lessons }: { progress: TrainingProgress; lessons: Lesson[] }) {
  const t = useTr();
  const done = doneCount(progress, lessons);
  return (
    <div className="course-progress">
      <div
        className="course-progress-bar"
        role="progressbar"
        aria-label={t('Videos done')}
        aria-valuemin={0}
        aria-valuemax={lessons.length}
        aria-valuenow={done}
      >
        {lessons.map((l) => (
          <span key={l.slug} className={progress.done[l.slug] ? 'on' : undefined} />
        ))}
      </div>
      <p className="muted small" data-testid="course-progress">
        {t('{done} of {length} videos done', { done, length: lessons.length })}
      </p>
    </div>
  );
}

/** The video's words, read from its captions file. Empty until it arrives, or if it can't be read. */
function useTranscript(url: string): string[] {
  const [words, setWords] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    fetch(url)
      .then((r) => (r.ok ? r.text() : ''))
      .then((t) => alive && setWords(transcript(t)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [url]);
  return words;
}

export function GetHelp({ course = 'managers' }: { course?: CourseKey }) {
  const t = useTr();
  // Employees' questions are about their own site, which their manager knows best.
  if (course === 'employees')
    return (
      <section className="panel-card training-help">
        <h3>{t('Get help')}</h3>
        <p>
          {t(
            'Questions about your site or the map? Ask your manager. They can fix anything on the map and give you the site code.',
          )}
        </p>
      </section>
    );
  return (
    <section className="panel-card training-help">
      <h3>{t('Get help')}</h3>
      <p>
        <T
          text="Can’t find the answer? Call {phone} or email {email}, and a person on our team will help you. Have your company and site name ready, and say what you were trying to do."
          phone={<a href={`tel:${SUPPORT_TEL}`}>{SUPPORT_PHONE}</a>}
          email={<a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>}
        />
      </p>
    </section>
  );
}
