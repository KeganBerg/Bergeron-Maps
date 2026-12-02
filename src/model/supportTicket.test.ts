import { describe, expect, it } from 'vitest';
import {
  badgeCount,
  emptyTicket,
  isNew,
  messageTime,
  statusLabel,
  ticketProblem,
  type SupportTicket,
} from './supportTicket';

describe('support tickets', () => {
  const ready = {
    ...emptyTicket(),
    topic: 'broken' as const,
    subject: 'Map will not open',
    details: 'It spins forever.',
  };

  it('is ready once it has a topic, a title and some details', () => {
    expect(ticketProblem(ready)).toBeNull();
  });

  it('says what is missing, one thing at a time', () => {
    expect(ticketProblem(emptyTicket())).toBe('Choose what this is about.');
    expect(ticketProblem({ ...ready, subject: '  ' })).toBe('Give the ticket a short title.');
    expect(ticketProblem({ ...ready, details: 'help' })).toMatch(/a little more/);
    expect(ticketProblem({ ...ready, subject: 'x'.repeat(121) })).toMatch(/under 120/);
    expect(ticketProblem({ ...ready, details: 'x'.repeat(4001) })).toMatch(/under 4000/);
  });

  const ticket = (over: Partial<SupportTicket>): SupportTicket => ({
    id: 't1',
    number: '482193',
    company_id: 'c1',
    site_id: null,
    email: 'manager@company.test',
    topic: 'Something isn’t working',
    urgency: 'Normal',
    subject: 'Map will not open',
    status: 'open',
    created_at: '2026-12-02T10:00:00Z',
    last_message_at: '2026-12-02T10:00:00Z',
    customer_seen_at: '2026-12-02T10:00:00Z',
    support_seen_at: null,
    ...over,
  });

  it('says where a ticket stands from each side', () => {
    expect(statusLabel('open', 'customer')).toBe('Waiting for our team');
    expect(statusLabel('answered', 'customer')).toBe('Replied');
    expect(statusLabel('open', 'support')).toBe('Needs a reply');
    expect(statusLabel('answered', 'support')).toBe('Waiting on the customer');
    expect(statusLabel('closed', 'support')).toBe('Closed');
  });

  it('marks a ticket new for the customer when our reply came after they last looked', () => {
    const replied = ticket({ status: 'answered', last_message_at: '2026-12-02T11:00:00Z' });
    expect(isNew(replied, 'customer')).toBe(true);
    expect(isNew({ ...replied, customer_seen_at: '2026-12-02T11:05:00Z' }, 'customer')).toBe(false);
    // Their own message doesn't count as new for them.
    expect(isNew(ticket({ last_message_at: '2026-12-02T11:00:00Z' }), 'customer')).toBe(false);
  });

  it('marks a ticket new for our team until we open it, and again when the customer writes back', () => {
    expect(isNew(ticket({}), 'support')).toBe(true);
    const seen = ticket({ support_seen_at: '2026-12-02T10:30:00Z' });
    expect(isNew(seen, 'support')).toBe(false);
    expect(isNew({ ...seen, last_message_at: '2026-12-02T12:00:00Z' }, 'support')).toBe(true);
    expect(isNew({ ...seen, status: 'answered', last_message_at: '2026-12-02T12:00:00Z' }, 'support')).toBe(false);
  });

  it('keeps the red badge short', () => {
    expect(badgeCount(3)).toBe('3');
    expect(badgeCount(12)).toBe('9+');
  });

  it('says when a message came in plain words', () => {
    const now = new Date(2026, 11, 2, 15, 0);
    expect(messageTime(new Date(2026, 11, 2, 14, 14).toISOString(), now, 'en-US')).toBe('Today, 2:14 PM');
    expect(messageTime(new Date(2026, 11, 1, 9, 3).toISOString(), now, 'en-US')).toBe('Yesterday, 9:03 AM');
    expect(messageTime(new Date(2026, 10, 28, 16, 40).toISOString(), now, 'en-US')).toBe('Nov 28, 4:40 PM');
    expect(messageTime(new Date(2025, 10, 28, 16, 40).toISOString(), now, 'en-US')).toBe('Nov 28, 2025, 4:40 PM');
  });
});
