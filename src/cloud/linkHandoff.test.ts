import { describe, expect, it } from 'vitest';
import { handLinkToWaitingTab, waitForEmailLink, type OpenChannel } from './linkHandoff';
import type { SignInProblem } from './signInProblem';

/** Tabs in one browser: every channel with the same name hears the others, never itself. */
function browser(): OpenChannel {
  const open: { name: string; fns: ((e: MessageEvent) => void)[]; closed: boolean }[] = [];
  return (name) => {
    const me = { name, fns: [] as ((e: MessageEvent) => void)[], closed: false };
    open.push(me);
    return {
      postMessage: (data) =>
        queueMicrotask(() =>
          open
            .filter((c) => c !== me && c.name === name && !c.closed)
            .forEach((c) => c.fns.forEach((fn) => fn({ data } as MessageEvent))),
        ),
      addEventListener: (_t, fn) => me.fns.push(fn as (e: MessageEvent) => void),
      close: () => {
        me.closed = true;
      },
    };
  };
}

const link = { tokenHash: 'abc', type: 'email' };
const waits = { answer: 50, signIn: 200 };

describe('handing the email link to the tab that asked for it', () => {
  it('the waiting tab signs in with the link', async () => {
    const tabs = browser();
    const used: string[] = [];
    waitForEmailLink(async (l) => {
      used.push(l.tokenHash);
      return null;
    }, tabs);
    expect(await handLinkToWaitingTab(link, tabs, waits)).toBeNull();
    expect(used).toEqual(['abc']);
  });

  it('with no sign-in tab open (another browser, or an email scanner) nobody answers', async () => {
    const tabs = browser();
    expect(await handLinkToWaitingTab(link, tabs, waits)).toBe('nobody');
  });

  it('only one of several waiting tabs uses the link', async () => {
    const tabs = browser();
    let uses = 0;
    for (let i = 0; i < 3; i++)
      waitForEmailLink(async () => {
        uses++;
        return null;
      }, tabs);
    expect(await handLinkToWaitingTab(link, tabs, waits)).toBeNull();
    await new Promise((r) => setTimeout(r, 20));
    expect(uses).toBe(1);
  });

  it('passes back why signing in failed', async () => {
    const tabs = browser();
    const expired: SignInProblem = { kind: 'link' };
    waitForEmailLink(async () => expired, tabs);
    expect(await handLinkToWaitingTab(link, tabs, waits)).toEqual(expired);
  });

  it('a tab that stopped listening is not asked', async () => {
    const tabs = browser();
    const stop = waitForEmailLink(async () => null, tabs);
    stop();
    expect(await handLinkToWaitingTab(link, tabs, waits)).toBe('nobody');
  });

  it('works without BroadcastChannel (older browsers): this tab finishes signing in itself', async () => {
    expect(await handLinkToWaitingTab(link, () => null, waits)).toBe('nobody');
  });
});
