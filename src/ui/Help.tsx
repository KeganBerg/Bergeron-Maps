import { useEffect, useState } from 'react';
import {
  LESSONS,
  lessonLength,
  lessonLink,
  lessonsFor,
  QUESTIONS_ROUTE,
  TRAINING_ROUTE,
  type Lesson,
  type LessonTopic,
} from '../model/lessons';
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

/** One video link: the title and how long it takes. Opens the Training page in a new tab, so the work here stays put. */
export function LessonLink({ lesson }: { lesson: Lesson }) {
  return (
    <a
      className="lesson-link"
      href={lessonLink(lesson)}
      target="_blank"
      rel="noopener"
      data-testid={`lesson-${lesson.slug}`}
    >
      <Icon name="play" size={16} />
      <span className="lesson-title">{lesson.title}</span>
      <span className="muted small">{lessonLength(lesson)}</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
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
  const lessons = topic ? lessonsFor(topic) : LESSONS;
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
          <h3>{topic ? 'Videos for this page' : 'Short videos'}</h3>
          <div className="lesson-list">
            {lessons.map((l) => (
              <LessonLink key={l.slug} lesson={l} />
            ))}
          </div>
          <p className="help-links">
            <a className="btn" href={`#${TRAINING_ROUTE}`} target="_blank" rel="noopener">
              All training videos
            </a>
            <a className="btn" href={`#${QUESTIONS_ROUTE}`} target="_blank" rel="noopener">
              Common questions
            </a>
            {onShortcuts && (
              <button className="btn" onClick={onShortcuts}>
                Keyboard shortcuts
              </button>
            )}
          </p>
        </section>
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
