import { useTr } from '../i18n/appText';
import { T } from '../i18n/T';
import { useEffect, useState } from 'react';
import { courseLessons, lessonFiles, lessonLength, lessonsFor, type Lesson, type LessonTopic } from '../model/lessons';
import { canOpenTicket, SupportTicketDialog } from '../cloud/SupportTicket';
import { useSupportCounts } from '../cloud/supportInbox';
import { MyTicketsDialog } from '../cloud/SupportThreads';
import { badgeCount } from '../model/supportTicket';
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

const TICKETS_EVENT = 'bm:tickets';

export function openHelp(topic?: LessonTopic) {
  window.dispatchEvent(new CustomEvent<LessonTopic | undefined>(EVENT, { detail: topic }));
}

/**
 * Opens Help and support at My tickets, or at one ticket (the link in a reply email). Kept until it is
 * closed, so it stays open when the page changes under it.
 */
let pendingTickets: { ticket?: string } | null = null;
export function openTickets(ticket?: string) {
  pendingTickets = { ticket };
  window.dispatchEvent(new CustomEvent<string | undefined>(TICKETS_EVENT, { detail: ticket }));
}

type HelpView = { view: 'help'; topic?: LessonTopic } | { view: 'new' } | { view: 'tickets'; ticket?: string };

/** Rendered once per page (in the app header, or beside the editor). */
export function HelpHost({ onShortcuts }: { onShortcuts?: () => void }) {
  const [open, setOpen] = useState<HelpView | null>(null);
  const { replies } = useSupportCounts();
  useEffect(() => {
    const show = (e: Event) => setOpen({ view: 'help', topic: (e as CustomEvent<LessonTopic | undefined>).detail });
    const tickets = (e: Event) => setOpen({ view: 'tickets', ticket: (e as CustomEvent<string | undefined>).detail });
    // Still open from a link: the page changed under it (#/tickets/<id> goes on to Maps), so show it here.
    if (pendingTickets) setOpen({ view: 'tickets', ticket: pendingTickets.ticket });
    window.addEventListener(EVENT, show);
    window.addEventListener(TICKETS_EVENT, tickets);
    return () => {
      window.removeEventListener(EVENT, show);
      window.removeEventListener(TICKETS_EVENT, tickets);
    };
  }, []);
  if (!open) return null;
  const close = () => {
    pendingTickets = null;
    setOpen(null);
  };
  const help = () => {
    pendingTickets = null;
    setOpen({ view: 'help' });
  };
  if (open.view === 'new')
    return (
      <SupportTicketDialog onClose={close} onBack={help} onTickets={(id) => setOpen({ view: 'tickets', ticket: id })} />
    );
  if (open.view === 'tickets')
    return (
      <MyTicketsDialog
        key={open.ticket ?? 'list'}
        openId={open.ticket}
        replies={replies}
        onClose={close}
        onBack={help}
        onNew={canOpenTicket() ? () => setOpen({ view: 'new' }) : undefined}
      />
    );
  return (
    <HelpDialog
      topic={open.topic}
      onClose={close}
      replies={replies}
      onTicket={canOpenTicket() ? () => setOpen({ view: 'new' }) : undefined}
      onTickets={canOpenTicket() || replies > 0 ? () => setOpen({ view: 'tickets' }) : undefined}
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
  const t = useTr();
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
        <span className="lesson-title">{t(lesson.title)}</span>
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
  onTicket,
  onTickets,
  replies,
}: {
  topic?: LessonTopic;
  onClose: () => void;
  onShortcuts?: () => void;
  /** Managers only: opens the support ticket form in place of this window. */
  onTicket?: () => void;
  /** Opens the tickets this person sent, with our replies. */
  onTickets?: () => void;
  /** Replies from our team not read yet: the red count on My tickets. */
  replies: number;
}) {
  const t = useTr();
  // The videos for what the person is doing come first; the full course is one click away.
  const [all, setAll] = useState(!topic);
  const [playing, setPlaying] = useState<string | null>(null);
  const [questions, setQuestions] = useState(false);
  const lessons = all || !topic ? courseLessons('managers') : lessonsFor(topic);
  return (
    <Dialog
      title={t('Help and support')}
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          {t('Close')}
        </button>
      }
    >
      <div className="help" data-testid="help-dialog">
        <section>
          <h3>{all ? t('Short videos') : t('Videos for this page')}</h3>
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
                {t('All training videos')}
              </button>
            )}
            <button
              className="btn"
              aria-expanded={questions}
              onClick={() => setQuestions((q) => !q)}
              data-testid="help-questions"
            >
              {t('Common questions')}
            </button>
            {onShortcuts && (
              <button className="btn" onClick={onShortcuts}>
                {t('Keyboard shortcuts')}
              </button>
            )}
          </p>
        </section>
        {questions && (
          <section data-testid="help-question-list">
            <h3>{t('Common questions')}</h3>
            {QUESTIONS.flatMap(([, items]) => items).map(([q, a]) => (
              <details key={q} className="question">
                <summary>{t(q)}</summary>
                <p>{t(a)}</p>
              </details>
            ))}
          </section>
        )}
        <section>
          <h3>{t('Talk to us')}</h3>
          <p>
            <T
              text="Call {phone} or email {email} and we’ll walk you through it."
              phone={<a href={`tel:${SUPPORT_TEL}`}>{SUPPORT_PHONE}</a>}
              email={<a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>}
            />
          </p>
          {(onTicket || onTickets) && (
            <p className="help-ticket">
              {onTicket && (
                <button className="btn primary" onClick={onTicket} data-testid="help-ticket">
                  {t('Open a support ticket')}
                </button>
              )}
              {onTickets && (
                <button className="btn" onClick={onTickets} data-testid="help-my-tickets">
                  {t('My tickets')}
                  {replies > 0 && (
                    <span className="nav-count" aria-label={t.n(replies, '{n} new reply', '{n} new replies')}>
                      {badgeCount(replies)}
                    </span>
                  )}
                </button>
              )}
            </p>
          )}
        </section>
      </div>
    </Dialog>
  );
}
