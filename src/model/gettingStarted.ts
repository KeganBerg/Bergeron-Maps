import { msg } from '../i18n/msg';
/**
 * The account lead's first steps after buying online (worker/accounts.js opens the account with
 * one site called FIRST_SITE_NAME). Shown on the home page until every step is done, so a new
 * client gets from an empty account to a map visitors can scan without a call.
 */
export const FIRST_SITE_NAME = 'First location';

import type { LessonTopic } from './lessons';

export type StartStepKey = 'name' | 'map' | 'publish' | 'sign' | 'team';

export type StartStep = {
  key: StartStepKey;
  label: string;
  hint: string;
  done: boolean;
  /** The video that shows how (model/lessons.ts), for a "Watch how" link beside the step. */
  lesson?: LessonTopic;
};

export type StartProgress = {
  sites: string[];
  maps: { publishedAt?: string | null }[];
  /** A "You are here" sign was printed from this browser (see markSignPrinted). */
  signPrinted: boolean;
  /** People with access to the company, the account lead included and invitations counted; null while loading. */
  people: number | null;
};

export function gettingStartedSteps({ sites, maps, signPrinted, people }: StartProgress): StartStep[] {
  const named = sites.length > 0 && !sites.includes(FIRST_SITE_NAME);
  return [
    {
      key: 'name',
      label: msg('Add your site'),
      hint: msg('Your site name and address. Add other locations on Sites & people.'),
      done: named,
    },
    {
      key: 'map',
      label: msg('Build your first map'),
      hint: msg('Answer four questions and we lay out the rows, or start from a photo of your sketch.'),
      done: maps.length > 0,
      lesson: 'build',
    },
    {
      key: 'publish',
      label: msg('Publish it'),
      hint: msg('Your changes stay in draft until you publish.'),
      done: maps.some((m) => !!m.publishedAt),
      lesson: 'publish',
    },
    {
      key: 'sign',
      label: msg('Print QR signs'),
      hint: msg('On your live map, click QR signs to print one for each floor.'),
      done: signPrinted,
    },
    {
      key: 'team',
      label: msg('Give your team access'),
      hint: msg('Share the site code, or add managers by email on Sites & people.'),
      done: (people ?? 0) > 1,
      lesson: 'team',
    },
  ];
}

/** The checklist shows until every step is done, unless the account lead hides it. */
export function showGettingStarted(steps: StartStep[], hidden: boolean): boolean {
  return !hidden && steps.some((s) => !s.done);
}

/** The map a step's button opens: the first live map, or the first draft when none is live. */
export function mapToOpen<M extends { id: string; publishedAt?: string | null }>(maps: M[]): M | undefined {
  return maps.find((m) => !!m.publishedAt) ?? maps[0];
}

const SIGN_PRINTED_KEY = 'bm-sign-printed';

/** Kept in the browser: printing happens in a print window, and the checklist only needs a tick. */
export function signPrinted(): boolean {
  try {
    return localStorage.getItem(SIGN_PRINTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markSignPrinted(): void {
  try {
    localStorage.setItem(SIGN_PRINTED_KEY, '1');
  } catch {
    /* the step stays open; the sign still printed */
  }
}
