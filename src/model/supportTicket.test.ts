import { describe, expect, it } from 'vitest';
import { emptyTicket, ticketNumber, ticketProblem } from './supportTicket';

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

  it('numbers tickets with easy-to-read letters', () => {
    expect(ticketNumber(() => 0)).toBe('BM-AAAAAA');
    expect(ticketNumber()).toMatch(/^BM-[A-HJ-NP-Z2-9]{6}$/);
  });
});
