import { useEffect, useRef, type ReactNode } from 'react';
import { AppHeader } from '../home/HomePage';
import { courseMinutes, findLesson, LESSONS, lessonFiles, lessonLength, lessonRoute } from '../model/lessons';
import { QUESTIONS } from '../model/questions';
import { doneCount, finishedOn, nextLesson } from '../model/trainingProgress';
import { Icon } from '../ui/icons';
import { Certificate } from './TrainingCertificate';
import { CourseProgress, GetHelp, LessonView } from './TrainingLesson';
import { useTrainingProgress } from './trainingStore';

/**
 * Training: Bergeron Maps University inside the app, for the people who build and manage maps.
 * The course page leads with where someone left off (or their certificate once they finish), then the
 * six videos in order with a check on each one done. One lesson plays at #/training/<slug> with a quick
 * check after it (TrainingLesson.tsx). #/training/questions scrolls to the common questions.
 * Progress is saved on the person's own sign-in (trainingStore.ts).
 */
export function TrainingPage({
  nav,
  account,
  part,
  email = '',
  company = '',
}: {
  nav?: ReactNode;
  account?: ReactNode;
  part?: string;
  email?: string;
  company?: string;
}) {
  const lesson = findLesson(part);
  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className="home-main training" data-testid="training-page">
        <div className="page-head">
          <h2>Bergeron Maps University</h2>
        </div>
        {lesson ? (
          <LessonView key={lesson.slug} lesson={lesson} />
        ) : (
          <Course questions={part === 'questions'} email={email} company={company} />
        )}
      </main>
    </div>
  );
}

function Course({ questions, email, company }: { questions: boolean; email: string; company: string }) {
  const progress = useTrainingProgress();
  const questionsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (questions) questionsRef.current?.scrollIntoView({ block: 'start' });
  }, [questions]);
  const next = nextLesson(progress, LESSONS);
  const finished = finishedOn(progress, LESSONS);
  const done = doneCount(progress, LESSONS);
  return (
    <>
      {finished ? (
        <Certificate email={email} company={company} day={finished} />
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
              <h3 id="course-next-title">{done === 0 ? 'Start the course' : 'Pick up where you left off'}</h3>
              <p className="course-next-name">
                <strong>
                  Video {LESSONS.indexOf(next) + 1}: {next.title}
                </strong>
                <span className="muted">{lessonLength(next)}</span>
              </p>
              <p className="muted">{next.summary}</p>
              <CourseProgress progress={progress} />
              <a className="btn primary" href={`#${lessonRoute(next)}`} data-testid="training-start">
                <Icon name="play" size={16} />
                {done === 0 ? 'Start with video 1' : `Play video ${LESSONS.indexOf(next) + 1}`}
              </a>
            </div>
          </section>
        )
      )}

      <section className="course" aria-labelledby="course-title">
        <div className="course-head">
          <h3 id="course-title">The course</h3>
          <p className="muted">
            {LESSONS.length} short videos, about {courseMinutes()} minutes in all, each with a quick check. Watch them
            in order, from signing in to getting your team on the map.
          </p>
        </div>
        <ol className="course-list">
          {LESSONS.map((l, i) => {
            const isDone = !!progress.done[l.slug];
            const right = progress.checks[l.slug];
            return (
              <li key={l.slug} className={isDone ? 'done' : l === next ? 'next' : undefined}>
                <a className="course-row" href={`#${lessonRoute(l)}`} data-testid={`training-${l.slug}`}>
                  <span className="course-thumb">
                    <img src={lessonFiles(l).thumb} alt="" width={960} height={540} loading="lazy" />
                    <span className="course-length">{lessonLength(l)}</span>
                  </span>
                  <span className="course-row-text">
                    <span className="muted small">Video {i + 1}</span>
                    <strong>{l.title}</strong>
                    <span className="muted">{l.summary}</span>
                  </span>
                  <span className="course-state">
                    {isDone ? (
                      <>
                        <span className="done-mark" role="img" aria-label="Watched">
                          <Icon name="check" size={16} />
                        </span>
                        {right !== undefined && (
                          <span className="muted small">
                            {right} of {l.check.length} right
                          </span>
                        )}
                      </>
                    ) : (
                      l === next && (
                        <span className="next-mark" role="img" aria-label="Up next">
                          <Icon name="play" size={14} />
                        </span>
                      )
                    )}
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </section>

      <section ref={questionsRef} className="training-questions" aria-labelledby="questions-title">
        <h3 id="questions-title">Common questions</h3>
        <div className="question-groups">
          {QUESTIONS.map(([group, items]) => (
            <div key={group}>
              <h4>{group}</h4>
              {items.map(([q, a]) => (
                <details key={q} className="question">
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          ))}
        </div>
      </section>
      <GetHelp />
    </>
  );
}
