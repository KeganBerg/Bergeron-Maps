import { useTr, tr } from '../i18n/appText';
import { useEffect, useState } from 'react';
import {
  badgeCount,
  isNew,
  messageTime,
  REPLY_MAX,
  statusLabel,
  type SupportMessage,
  type SupportTicket,
  type TicketSide,
} from '../model/supportTicket';
import { Dialog } from '../ui/Dialog';
import { supabase } from './client';
import { closeTicket, markTicketSeen, myTickets, replyToTicket, ticketMessages } from './supportInbox';
import { FilePicker, MessageFiles } from './TicketAttachments';
import { ticketFileLinks, ticketFiles, TicketFilesError, uploadTicketFiles, type TicketFile } from './ticketFiles';

/**
 * A support ticket read like an email thread: every message in order, each with who wrote it and when,
 * then a box to reply. The manager who opened it sees our replies as "Bergeron Maps support"; our team
 * sees the manager's email. Opening the thread marks it read for whoever opened it.
 */
export function TicketThread({
  ticket,
  side,
  meta,
  onChanged,
}: {
  ticket: SupportTicket;
  side: TicketSide;
  /** Extra lines under the title, such as the company and site on our team's page. */
  meta?: string;
  /** After a reply or close, so the list around it can refresh its status. */
  onChanged?: () => void;
}) {
  const t = useTr();
  const [messages, setMessages] = useState<SupportMessage[] | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<TicketFile[]>([]);
  const [links, setLinks] = useState(new Map<string, string>());
  const [chosen, setChosen] = useState<File[]>([]);

  const load = async () => {
    try {
      const [list, attached] = await Promise.all([ticketMessages(ticket.id), ticketFiles(supabase!, ticket.id)]);
      setMessages(list);
      setFiles(attached);
      setLinks(
        await ticketFileLinks(
          supabase!,
          attached.map((f) => f.path),
        ).catch(() => new Map<string, string>()),
      );
    } catch {
      setError(tr('This ticket couldn’t be loaded. Check your connection and try again.'));
    }
  };
  useEffect(() => {
    setMessages(null);
    setDraft('');
    setChosen([]);
    setError(null);
    void load();
    void markTicketSeen(ticket.id).then(() => onChanged?.());
  }, [ticket.id]);

  const send = async () => {
    if (!draft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const uploaded = chosen.length ? await uploadTicketFiles(supabase!, ticket.company_id, chosen) : [];
      await replyToTicket(ticket.id, draft.trim(), uploaded);
      setDraft('');
      setChosen([]);
      await load();
      onChanged?.();
    } catch (e) {
      if (e instanceof TicketFilesError) setError(e.message);
      else setError(tr('Your reply couldn’t be sent. Check your connection and try again.'));
    }
    setBusy(false);
  };
  const close = async () => {
    setBusy(true);
    try {
      await closeTicket(ticket.id);
      onChanged?.();
    } catch {
      setError(tr('The ticket couldn’t be closed. Try again.'));
    }
    setBusy(false);
  };

  const who = (m: SupportMessage) =>
    m.from_support === (side === 'support') ? t('You') : m.from_support ? t('Bergeron Maps support') : ticket.email;

  return (
    <div className="thread" data-testid="ticket-thread">
      <header className="thread-head">
        <h3>{ticket.subject}</h3>
        <p className="muted small">
          {t('Ticket #')}
          {ticket.number}, {statusLabel(ticket.status, side)}
          {meta ? `, ${meta}` : ''}
        </p>
      </header>
      {messages === null && !error && <p className="muted">{t('Loading…')}</p>}
      <ol className="thread-messages">
        {(messages ?? []).map((m) => (
          <li
            key={m.id}
            className={`thread-message${m.from_support ? ' from-support' : ''}`}
            data-testid="thread-message"
          >
            <div className="thread-from">
              <strong>{who(m)}</strong>
              <span className="muted small">{messageTime(m.created_at)}</span>
            </div>
            <p>{m.body}</p>
            <MessageFiles files={files.filter((f) => f.message_id === m.id)} links={links} />
          </li>
        ))}
      </ol>
      {error && (
        <p className="ticket-problem" role="alert">
          {error}
        </p>
      )}
      <form
        className="thread-reply"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label>
          {ticket.status === 'closed' ? t('Reply to open this ticket again') : t('Reply')}
          <textarea
            rows={4}
            value={draft}
            maxLength={REPLY_MAX}
            onChange={(e) => setDraft(e.target.value)}
            data-testid="thread-reply"
          />
        </label>
        <FilePicker files={chosen} onChange={setChosen} onProblem={setError} disabled={busy} />
        <div className="thread-actions">
          <button className="btn primary" disabled={busy || !draft.trim()} data-testid="thread-send">
            {busy ? t('Sending…') : t('Send reply')}
          </button>
          {ticket.status !== 'closed' && (
            <button
              type="button"
              className="btn"
              onClick={() => void close()}
              disabled={busy}
              data-testid="thread-close"
            >
              {t('Close ticket')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

/** One ticket in a list: its title, number and state, with a red dot while something new waits in it. */
export function TicketRow({
  ticket,
  side,
  extra,
  current,
  onOpen,
}: {
  ticket: SupportTicket;
  side: TicketSide;
  extra?: string;
  current?: boolean;
  onOpen: () => void;
}) {
  const t = useTr();
  const fresh = isNew(ticket, side);
  return (
    <button
      type="button"
      className={`ticket-row${fresh ? ' new' : ''}${current ? ' on' : ''}`}
      aria-current={current ? 'true' : undefined}
      onClick={onOpen}
      data-testid={`ticket-row-${ticket.number}`}
    >
      <span className="ticket-row-text">
        <strong>{ticket.subject}</strong>
        <span className="muted small">
          #{ticket.number}, {statusLabel(ticket.status, side)}
          {extra ? `, ${extra}` : ''}
        </span>
      </span>
      <span className="muted small ticket-row-time">{messageTime(ticket.last_message_at)}</span>
      {fresh && <span className="new-dot" aria-label={t('New reply')} />}
    </button>
  );
}

/**
 * Help and support > My tickets: the tickets this person sent, and each one's thread. `openId` opens one
 * straight away, from the link in a reply email.
 */
export function MyTicketsDialog({
  openId,
  replies,
  onClose,
  onBack,
  onNew,
}: {
  openId?: string;
  replies: number;
  onClose: () => void;
  onBack: () => void;
  /** Opens the new ticket form; only for people who can open one. */
  onNew?: () => void;
}) {
  const t = useTr();
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<string | undefined>(openId);
  const load = () =>
    myTickets()
      .then((t) => setTickets(t))
      .catch(() => setError(true));
  useEffect(() => {
    void load();
  }, []);
  const shown = tickets?.find((t) => t.id === open);

  if (shown)
    return (
      <Dialog
        title={t('My tickets')}
        onClose={onClose}
        wide
        footer={
          <button className="btn" onClick={() => setOpen(undefined)} data-testid="tickets-back">
            {t('All my tickets')}
          </button>
        }
      >
        <TicketThread ticket={shown} side="customer" onChanged={() => void load()} />
      </Dialog>
    );

  return (
    <Dialog
      title={t('My tickets')}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onBack}>
            {t('Back')}
          </button>
          {onNew && (
            <button className="btn primary" onClick={onNew}>
              {t('Open a support ticket')}
            </button>
          )}
        </>
      }
    >
      <div className="my-tickets" data-testid="my-tickets">
        {replies > 0 && (
          <p className="muted">
            {t.n(replies, 'You have {count} new reply from our team.', 'You have {count} new replies from our team.', {
              count: badgeCount(replies),
            })}
          </p>
        )}
        {error && (
          <p className="ticket-problem" role="alert">
            {t('Your tickets couldn’t be loaded. Check your connection and try again.')}
          </p>
        )}
        {tickets === null && !error && <p className="muted">{t('Loading…')}</p>}
        {tickets?.length === 0 && (
          <p className="muted" data-testid="no-tickets">
            {t('You haven’t sent a ticket yet. When you do, you can follow our replies here.')}
          </p>
        )}
        <div className="ticket-list">
          {tickets?.map((t) => <TicketRow key={t.id} ticket={t} side="customer" onOpen={() => setOpen(t.id)} />)}
        </div>
      </div>
    </Dialog>
  );
}
