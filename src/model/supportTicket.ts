/**
 * Support tickets: a manager tells our team what went wrong or what they need, from Help and support.
 * The Worker (worker/support.js) emails the ticket to support@bergeronmaps.com with the manager as
 * the reply address, and a copy to the manager. Employees can't open one: their manager does.
 * The same lists are used by the form and by the Worker, so the words always match.
 */
export const TICKET_TOPICS = [
  { key: 'broken', label: 'Something isn’t working' },
  { key: 'map', label: 'Help building or changing a map' },
  { key: 'access', label: 'Access, sign-in or people' },
  { key: 'billing', label: 'Billing or my plan' },
  { key: 'idea', label: 'An idea or request' },
  { key: 'other', label: 'Something else' },
] as const;
export type TicketTopic = (typeof TICKET_TOPICS)[number]['key'];

export const TICKET_URGENCY = [
  { key: 'normal', label: 'Normal', hint: 'No rush, when you can.' },
  { key: 'high', label: 'Soon', hint: 'It slows my team down.' },
  { key: 'urgent', label: 'Urgent', hint: 'My team can’t use the map.' },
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
  if (t.subject.trim().length > SUBJECT_MAX) return `Keep the title under ${SUBJECT_MAX} characters.`;
  if (t.details.trim().length < 10) return 'Tell us a little more, so we can help the first time.';
  if (t.details.length > DETAILS_MAX) return `Keep the details under ${DETAILS_MAX} characters.`;
  return null;
}

/**
 * A short reference for the ticket, such as 482193 (shown as Ticket #482193), in the confirmation and the
 * email's subject so both sides can find the thread. Six digits only, so it is easy to read out on a
 * phone call in any language. It is only a reference, never a key to anything.
 */
export function ticketNumber(random: () => number = Math.random): string {
  return String(100000 + Math.floor(random() * 900000));
}
