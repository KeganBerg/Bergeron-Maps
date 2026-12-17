import { beforeEach, describe, expect, it } from 'vitest';
import { forgetSentEmail, rememberSentEmail, SENT_KEEP_MS, sentEmail } from './sentEmail';

describe('the address a sign-in email went to', () => {
  beforeEach(() => localStorage.clear());

  it('is remembered for as long as the code lasts', () => {
    rememberSentEmail('pat@example.com', 1_000);
    expect(sentEmail(1_000 + SENT_KEEP_MS - 1)).toBe('pat@example.com');
  });

  it('is forgotten once the code has expired', () => {
    rememberSentEmail('pat@example.com', 1_000);
    expect(sentEmail(1_000 + SENT_KEEP_MS)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('is forgotten after signing in or choosing another address', () => {
    rememberSentEmail('pat@example.com');
    forgetSentEmail();
    expect(sentEmail()).toBeNull();
  });

  it('ignores something unreadable or from a clock set back', () => {
    localStorage.setItem('bm.signinSent', '{oops');
    expect(sentEmail()).toBeNull();
    rememberSentEmail('pat@example.com', 10_000);
    expect(sentEmail(5_000)).toBeNull();
  });
});
