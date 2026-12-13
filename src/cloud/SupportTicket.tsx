import { useTr, tr } from '../i18n/appText';
import { useEffect, useState } from 'react';
import {
  DETAILS_MAX,
  emptyTicket,
  SUBJECT_MAX,
  TICKET_TOPICS,
  TICKET_URGENCY,
  ticketProblem,
  type TicketForm,
} from '../model/supportTicket';
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_TEL } from '../support';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/icons';
import { supabase } from './client';
import { openTicket } from './supportInbox';
import { FilePicker } from './TicketAttachments';
import { TicketFilesError, uploadTicketFiles } from './ticketFiles';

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

type Sent = { id: string; number: string };

/**
 * Uploads any files, saves the ticket (the database gives it its number), then the Worker emails it to
 * our team. Nothing is saved if a file is refused.
 */
async function sendTicket(company: string, t: TicketForm, files: File[]): Promise<Sent | string> {
  try {
    const uploaded = files.length ? await uploadTicketFiles(supabase!, company, files) : [];
    return await openTicket({
      company,
      site: t.siteId || null,
      topic: TICKET_TOPICS.find((x) => x.key === t.topic)?.label ?? 'Something else',
      urgency: TICKET_URGENCY.find((x) => x.key === t.urgency)?.label ?? 'Normal',
      subject: t.subject.trim(),
      body: t.details.trim(),
      files: uploaded,
    });
  } catch (e) {
    if (e instanceof TicketFilesError) return e.message;
    const msg = (e as { message?: string })?.message ?? '';
    if (/Too many/.test(msg))
      return tr('You’ve sent a lot of tickets today. Call us at {SUPPORTPHONE} instead.', {
        SUPPORTPHONE: SUPPORT_PHONE,
      });
    if (/Only managers/.test(msg)) return tr('Only managers can open a support ticket.');
    if (/Sign in/.test(msg)) return tr('Your sign-in has ended. Sign in again, then send the ticket.');
  }
  return tr('The ticket couldn’t be sent. Check your connection and try again, or call us at {SUPPORTPHONE}.', {
    SUPPORTPHONE: SUPPORT_PHONE,
  });
}

export function SupportTicketDialog({
  onClose,
  onBack,
  onTickets,
}: {
  onClose: () => void;
  onBack: () => void;
  /** Opens My tickets at the ticket just sent. */
  onTickets: (id: string) => void;
}) {
  const t = useTr();
  const company = ticketCompany;
  const [form, setForm] = useState<TicketForm>(emptyTicket);
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const set = <K extends keyof TicketForm>(k: K, v: TicketForm[K]) => setForm((x) => ({ ...x, [k]: v }));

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
  const problem = ticketProblem(form);

  const submit = async () => {
    setTried(true);
    if (problem) return;
    setBusy(true);
    setError(null);
    const r = await sendTicket(company.id, form, files);
    setBusy(false);
    if (typeof r === 'string') setError(r);
    else setSent(r);
  };

  if (sent)
    return (
      <Dialog
        title={t('Ticket sent')}
        onClose={onClose}
        footer={
          <>
            <button className="btn" onClick={() => onTickets(sent.id)} data-testid="ticket-see">
              {t('See the ticket')}
            </button>
            <button className="btn primary" onClick={onClose} data-testid="ticket-done">
              {t('Done')}
            </button>
          </>
        }
      >
        <div className="ticket-sent" data-testid="ticket-sent">
          <span className="ticket-check" aria-hidden="true">
            <Icon name="check" size={22} />
          </span>
          <p className="ticket-number">
            <strong>{t('Ticket #{number}', { number: sent.number })}</strong>
          </p>
          <p className="muted">
            {t(
              'A member of our team will reply shortly. You’ll get an email, and the reply shows under Help and support, My tickets.',
            )}
          </p>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      title={t('Open a support ticket')}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onBack} disabled={busy}>
            {t('Back')}
          </button>
          <button className="btn primary" onClick={() => void submit()} disabled={busy} data-testid="ticket-send">
            {busy ? t('Sending…') : t('Send ticket')}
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
          {t('Tell us what you need and our team at Bergeron Maps will get back to you. For {name}.', {
            name: company.name,
          })}
        </p>

        <fieldset className="ticket-group">
          <legend>{t('What is this about?')}</legend>
          <div className="ticket-topics" role="radiogroup">
            {TICKET_TOPICS.map((x) => (
              <button
                key={x.key}
                type="button"
                role="radio"
                aria-checked={form.topic === x.key}
                className={`ticket-choice${form.topic === x.key ? ' on' : ''}`}
                onClick={() => set('topic', x.key)}
                data-testid={`ticket-topic-${x.key}`}
              >
                {t(x.label)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="ticket-group">
          <legend>{t('How soon do you need help?')}</legend>
          <div className="segmented" role="radiogroup">
            {TICKET_URGENCY.map((x) => (
              <button
                key={x.key}
                type="button"
                role="radio"
                aria-checked={form.urgency === x.key}
                className={form.urgency === x.key ? 'on' : ''}
                onClick={() => set('urgency', x.key)}
                data-testid={`ticket-urgency-${x.key}`}
              >
                <strong>{t(x.label)}</strong>
                <span>{t(x.hint)}</span>
              </button>
            ))}
          </div>
          {form.urgency === 'urgent' && (
            <p className="muted small">
              {t('For the fastest help, also call us at')} <a href={`tel:${SUPPORT_TEL}`}>{SUPPORT_PHONE}</a>.
            </p>
          )}
        </fieldset>

        <div className="ticket-fields">
          {sites.length > 1 && (
            <label>
              {t('Site')}
              <select value={form.siteId} onChange={(e) => set('siteId', e.target.value)} data-testid="ticket-site">
                <option value="">{t('Whole company')}</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {t('Title')}
            <input
              value={form.subject}
              maxLength={SUBJECT_MAX}
              placeholder={t('For example: The map won’t open on phones')}
              onChange={(e) => set('subject', e.target.value)}
              data-testid="ticket-subject"
            />
          </label>
          <label>
            {t('What happened, or what do you need?')}
            <textarea
              rows={6}
              value={form.details}
              maxLength={DETAILS_MAX}
              placeholder={t('What were you trying to do? What did you see? Which map or floor?')}
              onChange={(e) => set('details', e.target.value)}
              data-testid="ticket-details"
            />
          </label>
          <FilePicker files={files} onChange={setFiles} onProblem={setFileProblem} disabled={busy} />
        </div>

        {fileProblem && (
          <p className="ticket-problem" role="alert">
            {fileProblem}
          </p>
        )}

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
          {t('Your request goes to {SUPPORTEMAIL}, and a member of our team will reply to you shortly.', {
            SUPPORTEMAIL: SUPPORT_EMAIL,
          })}
        </p>
      </form>
    </Dialog>
  );
}
