import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppHeader } from '../home/HomePage';
import {
  courseMinutes,
  findLesson,
  LESSONS,
  lessonFiles,
  lessonLength,
  lessonRoute,
  TRAINING_ROUTE,
  transcript,
  type Lesson,
} from '../model/lessons';
import { QUESTIONS } from '../model/questions';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEL } from '../support';

/**
 * Training: Bergeron Maps University inside the app, for the people who build and manage maps.
 * The course (model/lessons.ts), one lesson playing at #/training/<slug>, the common questions
 * (#/training/questions scrolls to them) and how to reach us. The videos show the real app with the
 * words on screen, and each lesson page has the words written out to read along or translate.
 */
export function TrainingPage({ nav, account, part }: { nav?: ReactNode; account?: ReactNode; part?: string }) {
  const lesson = findLesson(part);
  return (
    <div className="home">
      <AppHeader nav={nav}>{account}</AppHeader>
      <main className="home-main training" data-testid="training-page">
        <div className="page-head">
          <h2>
            Bergeron Maps University <span className="page-sub">Training</span>
          </h2>
        </div>
        {lesson ? <LessonView key={lesson.slug} lesson={lesson} /> : <Course questions={part === 'questions'} />}
      </main>
    </div>
  );
}

function Course({ questions }: { questions: boolean }) {
  const questionsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (questions) questionsRef.current?.scrollIntoView({ block: 'start' });
  }, [questions]);
  return (
    <>
      <section className="training-intro">
        <p>
          {LESSONS.length} short videos, about {courseMinutes()} minutes in all. Watch them in order, from signing in to
          getting your team on the map. Each one shows the real app, with the words on screen.
        </p>
        <a className="btn primary" href={`#${lessonRoute(LESSONS[0])}`} data-testid="training-start">
          Start with video 1
        </a>
      </section>
      <ol className="lesson-cards" aria-label="Videos">
        {LESSONS.map((l, i) => (
          <li key={l.slug}>
            <a className="lesson-card" href={`#${lessonRoute(l)}`} data-testid={`training-${l.slug}`}>
              <img src={lessonFiles(l).poster} alt="" width={1920} height={1080} loading="lazy" />
              <span className="muted small">
                Video {i + 1}, {lessonLength(l)}
              </span>
              <strong>{l.title}</strong>
              <span className="muted">{l.summary}</span>
            </a>
          </li>
        ))}
      </ol>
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

function LessonView({ lesson }: { lesson: Lesson }) {
  const index = LESSONS.indexOf(lesson);
  const prev = LESSONS[index - 1];
  const next = LESSONS[index + 1];
  const files = lessonFiles(lesson);
  const words = useTranscript(files.captions);
  return (
    <article className="lesson" data-testid="lesson-view">
      <a className="small" href={`#${TRAINING_ROUTE}`}>
        All videos
      </a>
      <h3>{lesson.title}</h3>
      <p className="muted small">
        Video {index + 1} of {LESSONS.length}, {lessonLength(lesson)}
      </p>
      {/* The words are burned into the picture, so the video needs no separate captions track. */}
      <video className="lesson-video" controls preload="metadata" poster={files.poster} src={files.video} />
      <div className="lesson-body">
        <section>
          <h4>In this video</h4>
          <ul>
            {lesson.learn.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <div className="lesson-steps">
            {prev && (
              <a className="btn" href={`#${lessonRoute(prev)}`}>
                Back: {prev.title}
              </a>
            )}
            {next ? (
              <a className="btn primary" href={`#${lessonRoute(next)}`} data-testid="lesson-next">
                Next video: {next.title}
              </a>
            ) : (
              <a className="btn primary" href={`#${TRAINING_ROUTE}/questions`}>
                Common questions
              </a>
            )}
          </div>
        </section>
        {words.length > 0 && (
          <section>
            <h4>What the video says</h4>
            <p className="muted small">Read along, or use your browser to translate this page.</p>
            <div className="lesson-words">
              {words.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        )}
      </div>
      <GetHelp />
    </article>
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

function GetHelp() {
  return (
    <section className="panel-card training-help">
      <h3>Get help</h3>
      <p>
        Can&apos;t find the answer? Call <a href={`tel:${SUPPORT_TEL}`}>{SUPPORT_PHONE}</a> or email{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>, and a person on our team will help you. Have your
        company and site name ready, and say what you were trying to do.
      </p>
    </section>
  );
}
