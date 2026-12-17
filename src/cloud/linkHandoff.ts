import { useSyncExternalStore } from 'react';
import type { SignInProblem } from './signInProblem';

/**
 * Pressing Sign in in the email opens a new tab: mail apps can't send a link
 * to a tab that is already open. So the new tab passes the link to the tab
 * where the person asked for the email, that tab signs in, and the new tab
 * says they can close it.
 *
 * It only hands over to a sign-in page open in this same browser that sent a sign-in email, and
 * that page only signs in if the link is for the address it asked for (SignInPage, client.ts). A work
 * email scanner opens links in a browser of its own, where no tab answers, so
 * it still only reaches the "Finish signing in" press and can't use the link up.
 */

const CHANNEL = 'bm.signin-link';
/** How long the new tab waits for a sign-in page to answer. Tabs answer within a few milliseconds. */
export const ANSWER_WAIT_MS = 800;
/** How long it waits for the other tab to finish signing in before offering Finish signing in here. */
export const SIGN_IN_WAIT_MS = 30_000;

export interface EmailLink {
  tokenHash: string;
  type: string;
}

type Message =
  | { kind: 'ask'; id: string }
  | { kind: 'here'; id: string; tab: string }
  | { kind: 'use'; id: string; tab: string; link: EmailLink }
  | { kind: 'done'; id: string; problem: SignInProblem | null };

interface Channel {
  postMessage(m: Message): void;
  addEventListener(type: 'message', fn: (e: MessageEvent<Message>) => void): void;
  close(): void;
}
export type OpenChannel = (name: string) => Channel | null;

const browserChannel: OpenChannel = (name) =>
  typeof BroadcastChannel === 'undefined' ? null : (new BroadcastChannel(name) as unknown as Channel);

const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

/**
 * What the tab opened from the email is doing: `asking` while it looks for
 * a waiting tab, `handedOver` once one took the link, `done` once that tab
 * is signed in. The app keeps this tab on the sign-in screen meanwhile, so
 * the sign-in it picks up from the other tab doesn't open the app here too.
 */
export type HandoffState = 'idle' | 'asking' | 'handedOver' | 'done';
let state: HandoffState = 'idle';
const listeners = new Set<() => void>();
export function setHandoffState(next: HandoffState) {
  state = next;
  listeners.forEach((fn) => fn());
}
export const useHandoffState = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );

/**
 * From the tab the email opened: gives the link to a sign-in page open in
 * this browser. Resolves `'nobody'` when no tab answered (or it stopped
 * answering), so this tab offers Finish signing in itself; otherwise with
 * what happened in the other tab (null = signed in).
 */
export function handLinkToWaitingTab(
  link: EmailLink,
  open: OpenChannel = browserChannel,
  waits = { answer: ANSWER_WAIT_MS, signIn: SIGN_IN_WAIT_MS },
): Promise<'nobody' | SignInProblem | null> {
  const channel = open(CHANNEL);
  if (!channel) return Promise.resolve('nobody');
  const id = newId();
  return new Promise((resolve) => {
    let taker: string | null = null;
    const end = (result: 'nobody' | SignInProblem | null) => {
      clearTimeout(timer);
      channel.close();
      resolve(result);
    };
    let timer = setTimeout(() => end('nobody'), waits.answer);
    channel.addEventListener('message', ({ data: m }) => {
      if (m.id !== id) return;
      // Several sign-in tabs may answer: the first one gets the link, so it is only used once.
      if (m.kind === 'here' && !taker) {
        taker = m.tab;
        clearTimeout(timer);
        timer = setTimeout(() => end('nobody'), waits.signIn);
        channel.postMessage({ kind: 'use', id, tab: m.tab, link });
        setHandoffState('handedOver');
      } else if (m.kind === 'done') end(m.problem);
    });
    channel.postMessage({ kind: 'ask', id });
  });
}

/**
 * On a sign-in page: answers a tab opened from the email and signs in here
 * with its link. Returns a function that stops listening.
 */
export function waitForEmailLink(
  signIn: (link: EmailLink) => Promise<SignInProblem | null>,
  open: OpenChannel = browserChannel,
): () => void {
  const channel = open(CHANNEL);
  if (!channel) return () => {};
  const tab = newId();
  channel.addEventListener('message', ({ data: m }) => {
    if (m.kind === 'ask') channel.postMessage({ kind: 'here', id: m.id, tab });
    else if (m.kind === 'use' && m.tab === tab) {
      void signIn(m.link)
        .catch((): SignInProblem => ({ kind: 'link' }))
        .then((problem) => channel.postMessage({ kind: 'done', id: m.id, problem }));
    }
  });
  return () => channel.close();
}
