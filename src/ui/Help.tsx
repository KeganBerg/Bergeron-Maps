import { useEffect, useState } from 'react';
import { LESSONS, lessonFiles, lessonLength, lessonsFor, type Lesson, type LessonTopic } from '../model/lessons';
import { QUESTIONS } from '../model/questions';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEL } from '../support';
import { Dialog } from './Dialog';
import { Icon } from './icons';

/**
 * Help and support: how to reach us, and the short videos for what the person is doing. Any
 * button opens it with openHelp(); the page's HelpHost shows it. A window event (like the
 * editor's bm:shortcuts) keeps the buttons free of the dialog's state.
 */
const EVENT = 'bm:help';

export function openHelp(topic?: LessonTopic) {
  window.dispatchEvent(new CustomEvent<LessonTopic | undefined>(EVENT, { detail: topic }));
}

/** Rendered once per page (in the app header, or beside the editor). */
export function HelpHost({ onShortcuts }: { onShortcuts?: () => void }) {
  const [open, setOpen] = useState<{ topic?: LessonTopic } | null>(null);
  useEffect(() => {
    const show = (e: Event) => setOpen({ topic: (e as CustomEvent<LessonTopic | undefined>).detail });
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);
  if (!open) return null;
  return (
    <HelpDialog
      topic={open.topic}
      onClose={() => setOpen(null)}
      onShortcuts={
        onShortcuts &&
        (() => {
          setOpen(null);
          onShortcuts();
        })
      }
    />
  );
}

/**
 * One video in the Help window: a row with the title and how long it takes. Choosing it opens the
 * video right below the row, so the person never leaves what they were doing.
 */
export function LessonRow({ lesson, open, onToggle }: { lesson: Lesson; open: boolean; onToggle: () => void }) {
  const files = lessonFiles(lesson);
  return (
    <div className={`lesson-row${open ? ' open' : ''}`}>
      <button
        type="button"
        className="lesson-link"
        aria-expanded={open}
        onClick={onToggle}
        data-testid={`lesson-${lesson.slug}`}
      >
        <Icon name={open ? 'close' : 'play'} size={16} />
        <span className="lesson-title">{lesson.title}</span>
        <span className="muted small">{lessonLength(lesson)}</span>
      </button>
      {open && (
        // The words are burned into the picture, so the video needs no separate captions track.
        <video
          className="lesson-inline"
          controls
          autoPlay
          playsInline
          preload="metadata"
          poster={files.poster}
          src={files.video}
          data-testid={`lesson-video-${lesson.slug}`}
        />
      )}
    </div>
  );
}

function HelpDialog({
  topic,
  onClose,
  onShortcuts,
}: {
  topic?: LessonTopic;
  onClose: () => void;
  onShortcuts?: () => void;
}) {
  // The videos for what the person is doing come first; the full course is one click away.
  const [all, setAll] = useState(!topic);
  const [playing, setPlaying] = useState<string | null>(null);
  const [questions, setQuestions] = useState(false);
  const lessons = all || !topic ? LESSONS : lessonsFor(topic);
  return (
    <Dialog
      title="Help and support"
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Close
        </button>
      }
    >
      <div className="help" data-testid="help-dialog">
        <section>
          <h3>{all ? 'Short videos' : 'Videos for this page'}</h3>
          <div className="lesson-list">
            {lessons.map((l) => (
              <LessonRow
                key={l.slug}
                lesson={l}
                open={playing === l.slug}
                onToggle={() => setPlaying((p) => (p === l.slug ? null : l.slug))}
              />
            ))}
          </div>
          <p className="help-links">
            {!all && (
              <button className="btn" onClick={() => setAll(true)} data-testid="help-all-videos">
                All training videos
              </button>
            )}
            <button
              className="btn"
              aria-expanded={questions}
              onClick={() => setQuestions((q) => !q)}
              data-testid="help-questions"
            >
              Common questions
            </button>
            {onShortcuts && (
              <button className="btn" onClick={onShortcuts}>
                Keyboard shortcuts
              </button>
            )}
          </p>
        </section>
        {questions && (
          <section data-testid="help-question-list">
            <h3>Common questions</h3>
            {QUESTIONS.flatMap(([, items]) => items).map(([q, a]) => (
              <details key={q} className="question">
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </section>
        )}
        <section>
          <h3>Talk to us</h3>
          <p>
            Call <a href={`tel:${SUPPORT_TEL}`}>{SUPPORT_PHONE}</a> or email{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and we&apos;ll walk you through it.
          </p>
        </section>
      </div>
    </Dialog>
  );
}
