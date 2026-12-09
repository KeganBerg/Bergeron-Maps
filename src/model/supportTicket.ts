import { tr } from '../i18n/appText';
import { msg } from '../i18n/msg';
/**
 * Support tickets: a manager tells our team what went wrong or what they need, from Help and support.
 * Each ticket is a thread kept in the database (migration 20261203000000): the manager follows it
 * under Help and support > My tickets, and our team answers it on the Support tickets page. The
 * Worker (worker/support.js) emails each new ticket and reply so nobody has to watch the app.
 * Employees can't open one: their manager does.
 */
export const TICKET_TOPICS = [
  { key: 'broken', label: msg('Something isn’t working') },
  { key: 'map', label: msg('Help building or changing a map') },
  { key: 'access', label: msg('Access, sign-in or people') },
  { key: 'billing', label: msg('Billing or my plan') },
  { key: 'idea', label: msg('An idea or request') },
  { key: 'other', label: msg('Something else') },
] as const;
export type TicketTopic = (typeof TICKET_TOPICS)[number]['key'];

export const TICKET_URGENCY = [
  { key: 'normal', label: msg('Normal'), hint: msg('No rush, when you can.') },
  { key: 'high', label: msg('Soon'), hint: msg('It slows my team down.') },
  { key: 'urgent', label: msg('Urgent'), hint: msg('My team can’t use the map.') },
] as const;
export type TicketUrgency = (typeof TICKET_URGENCY)[number]['key'];

export interface TicketForm {
  topic: TicketTopic | '';
  urgency: TicketUrgency;
  /** A site id, or '' for the whole company. */
  siteId: string;
  subject: string;
  details: string;
}

export const SUBJECT_MAX = 120;
export const DETAILS_MAX = 4000;

export const emptyTicket = (): TicketForm => ({ topic: '', urgency: 'normal', siteId: '', subject: '', details: '' });

/** What still needs filling in before the ticket can go, or null when it's ready. */
export function ticketProblem(t: TicketForm): string | null {
  if (!t.topic) return 'Choose what this is about.';
  if (!t.subject.trim()) return 'Give the ticket a short title.';
  if (t.subject.trim().length > SUBJECT_MAX)
    return tr('Keep the title under {SUBJECTMAX} characters.', { SUBJECTMAX: SUBJECT_MAX });
  if (t.details.trim().length < 10) return 'Tell us a little more, so we can help the first time.';
  if (t.details.length > DETAILS_MAX)
    return tr('Keep the details under {DETAILSMAX} characters.', { DETAILSMAX: DETAILS_MAX });
  return null;
}

export const REPLY_MAX = 4000;

/** open: waiting on our team. answered: our team replied, waiting on the customer. closed: done. */
export type TicketStatus = 'open' | 'answered' | 'closed';

/** A ticket as the app reads it (support_tickets). `email` is the person who opened it. */
export interface SupportTicket {
  id: string;
  /** Six digits, shown as "Ticket #482193". */
  number: string;
  company_id: string;
  site_id: string | null;
  email: string;
  topic: string;
  urgency: 'Normal' | 'Soon' | 'Urgent';
  subject: string;
  status: TicketStatus;
  created_at: string;
  last_message_at: string;
  customer_seen_at: string;
  support_seen_at: string | null;
}

export interface SupportMessage {
  id: string;
  ticket_id: string;
  /** True for our team's replies; false for the person who opened the ticket. */
  from_support: boolean;
  body: string;
  created_at: string;
}

/** Whose screen a ticket is on: the manager who opened it, or our team. */
export type TicketSide = 'customer' | 'support';

/** The ticket's state in words, from each side's point of view. */
export function statusLabel(status: TicketStatus, side: TicketSide): string {
  if (status === 'closed') return tr('Closed');
  if (side === 'customer') return status === 'answered' ? tr('Replied') : tr('Waiting for our team');
  return status === 'open' ? tr('Needs a reply') : tr('Waiting on the customer');
}

/** Something new in the ticket for this side since they last opened it. */
export function isNew(t: SupportTicket, side: TicketSide): boolean {
  if (side === 'customer') return t.status === 'answered' && t.last_message_at > t.customer_seen_at;
  return t.status === 'open' && (!t.support_seen_at || t.last_message_at > t.support_seen_at);
}

/** The number in a red badge: small numbers as they are, anything bigger as "9+". */
export const badgeCount = (n: number) => (n > 9 ? '9+' : String(n));

/** "Today, 2:14 PM", "Yesterday, 9:03 AM" or "Nov 28, 4:40 PM", for the thread and the list. */
export function messageTime(iso: string, now = new Date(), locale?: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  const date = d.toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
  return `${date}, ${time}`;
}
