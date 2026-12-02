import { useEffect, useState } from 'react';
import {
  DETAILS_MAX,
  emptyTicket,
  SUBJECT_MAX,
  TICKET_TOPICS,
  TICKET_URGENCY,
  ticketNumber,
  ticketProblem,
  type TicketForm,
} from '../model/supportTicket';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEL } from '../support';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/icons';
import { supabase } from './client';

/**
 * Support tickets from Help and support (model/supportTicket.ts). Only managers open them: the app
 * sets the company here when the person signed in can manage it (OnlineApp), and Help shows the
 * button only then. The Worker checks again before it sends anything (worker/support.js).
 */
let ticketCompany: { id: string; name: string } | null = null;
export function setSupportCompany(c: { id: string; name: string } | null) {
  ticketCompany = c;
}
export const canOpenTicket = () => ticketCompany !== null;

type Sent = { number: string };

async function sendTicket(company: string, t: TicketForm, site: string, number: string): Promise<string | null> {
  try {
    const { data } = await supabase!.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return 'Your sign-in has ended. Sign in again, then send the ticket.';
    const r = await fetch('/api/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        company,
        number,
        topic: TICKET_TOPICS.find((x) => x.key === t.topic)?.label,
        urgency: TICKET_URGENCY.find((x) => x.key === t.urgency)?.label,
        site,
        subject: t.subject.trim(),
        details: t.details.trim(),
        page: window.location.hash || '#/',
        browser: navigator.userAgent,
      }),
    });
    if (r.ok) return null;
    if (r.status === 429) return 'Too many tickets at once. Wait a minute and try again.';
    if (r.status === 403) return 'Only managers can open a support ticket.';
  } catch {
    /* falls through to the message below */
  }
  return `The ticket couldn’t be sent. Check your connection and try again, or call us at ${SUPPORT_PHONE}.`;
}

export function SupportTicketDialog({ onClose, onBack }: { onClose: () => void; onBack: () => void }) {
  const company = ticketCompany;
  const [t, setT] = useState<TicketForm>(emptyTicket);
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const set = <K extends keyof TicketForm>(k: K, v: TicketForm[K]) => setT((x) => ({ ...x, [k]: v }));

  // The sites this manager can see, so the ticket says where the problem is.
  useEffect(() => {
    if (!company) return;
    void supabase!
      .from('facilities')
      .select('id, name')
      .eq('company_id', company.id)
      .order('name')
      .then(({ data }) => {
        const list = (data ?? []) as { id: string; name: string }[];
        setSites(list);
        if (list.length === 1) set('siteId', list[0].id);
      });
  }, [company?.id]);

  if (!company) return null;
  const problem = ticketProblem(t);

  const submit = async () => {
    setTried(true);
    if (problem) return;
    setBusy(true);
    setError(null);
    const number = ticketNumber();
    const site = sites.find((s) => s.id === t.siteId)?.name ?? '';
    const err = await sendTicket(company.id, t, site, number);
    setBusy(false);
    if (err) setError(err);
    else setSent({ number });
  };

  if (sent)
    return (
      <Dialog
        title="Ticket sent"
        onClose={onClose}
        footer={
          <button className="btn primary" onClick={onClose} data-testid="ticket-done">
            Done
          </button>
        }
      >
        <div className="ticket-sent" data-testid="ticket-sent">
          <span className="ticket-check" aria-hidden="true">
            <Icon name="check" size={22} />
          </span>
          <p className="ticket-number">
            <strong>Ticket #{sent.number}</strong>
          </p>
          <p className="muted">
            A member of our team will reply to you by email shortly. We sent you a copy, so to add something, reply to
            it.
          </p>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      title="Open a support ticket"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onBack} disabled={busy}>
            Back
          </button>
          <button className="btn primary" onClick={() => void submit()} disabled={busy} data-testid="ticket-send">
            {busy ? 'Sending…' : 'Send ticket'}
          </button>
        </>
      }
    >
      <form
        className="ticket"
        data-testid="ticket-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="muted">
          Tell us what you need and our team at Bergeron Maps will get back to you by email. For {company.name}.
        </p>

        <fieldset className="ticket-group">
          <legend>What is this about?</legend>
          <div className="ticket-topics" role="radiogroup">
            {TICKET_TOPICS.map((x) => (
              <button
                key={x.key}
                type="button"
                role="radio"
                aria-checked={t.topic === x.key}
                className={`ticket-choice${t.topic === x.key ? ' on' : ''}`}
                onClick={() => set('topic', x.key)}
                data-testid={`ticket-topic-${x.key}`}
              >
                {x.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="ticket-group">
          <legend>How soon do you need help?</legend>
          <div className="segmented" role="radiogroup">
            {TICKET_URGENCY.map((x) => (
              <button
                key={x.key}
                type="button"
                role="radio"
                aria-checked={t.urgency === x.key}
                className={t.urgency === x.key ? 'on' : ''}
                onClick={() => set('urgency', x.key)}
                data-testid={`ticket-urgency-${x.key}`}
              >
                <strong>{x.label}</strong>
                <span>{x.hint}</span>
              </button>
            ))}
          </div>
          {t.urgency === 'urgent' && (
            <p className="muted small">
              For the fastest help, also call us at <a href={`tel:${SUPPORT_TEL}`}>{SUPPORT_PHONE}</a>.
            </p>
          )}
        </fieldset>

        <div className="ticket-fields">
          {sites.length > 1 && (
            <label>
              Site
              <select value={t.siteId} onChange={(e) => set('siteId', e.target.value)} data-testid="ticket-site">
                <option value="">Whole company</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Title
            <input
              value={t.subject}
              maxLength={SUBJECT_MAX}
              placeholder="For example: The map won’t open on phones"
              onChange={(e) => set('subject', e.target.value)}
              data-testid="ticket-subject"
            />
          </label>
          <label>
            What happened, or what do you need?
            <textarea
              rows={6}
              value={t.details}
              maxLength={DETAILS_MAX}
              placeholder="What were you trying to do? What did you see? Which map or floor?"
              onChange={(e) => set('details', e.target.value)}
              data-testid="ticket-details"
            />
          </label>
        </div>

        {tried && problem && (
          <p className="ticket-problem" role="alert">
            {problem}
          </p>
        )}
        {error && (
          <p className="ticket-problem" role="alert">
            {error}
          </p>
        )}
        <p className="muted small">
          Your request goes to {SUPPORT_EMAIL}, and a member of our team will reply to you shortly.
        </p>
      </form>
    </Dialog>
  );
}
