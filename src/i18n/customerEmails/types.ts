/**
 * The words of the emails customers get about buying and paying (worker/welcome.js, grace.js,
 * accounts.js, term.js, abandoned.js, quote.js), one file per language beside this one.
 *
 * Money and dates arrive already written in the language (customerEmails/index.ts formats them),
 * and every name a customer typed arrives already escaped, often wrapped in <strong>, so the
 * functions here only place them. Machine-drafted like the app's other words: native speakers
 * review them on the same sheets (docs/LANGUAGES.md).
 */

/** The facts a term email needs, already written out (company escaped). */
export interface TermFacts {
  company: string;
  /** "2 locations", from `locations`. */
  where: string;
  months: number;
  /** "$1,000.00 a month", from `perMonth`. */
  price: string;
  ends: string;
  noticeBy: string;
  begins: string;
  daysLeft: number;
  daysToNotice: number;
  /** "Reply to this email or write to support@…" as HTML. */
  tell: string;
}

interface TermEmail {
  subject: (f: TermFacts) => string;
  heading: (f: TermFacts) => string;
  lines: (f: TermFacts) => string[];
}

export interface CustomerWords {
  /** "Hi Pat," from the first name, or a plain greeting when there is none. */
  hello: (first: string) => string;
  team: string;
  welcomeAboard: string;
  thanks: string;
  helpHeading: string;
  /** `phone` and `email` are links. */
  helpBody: (phone: string, email: string) => string;
  /** The same without "or reply": for the sign-in emails, which Supabase sends with no reply address. */
  helpNoReply: (phone: string, email: string) => string;
  /** "1 day", "3 days". */
  days: (n: number) => string;
  /** "1 location", "3 locations". */
  locations: (n: number) => string;
  /** "$500.00 a month". */
  perMonth: (amount: string) => string;

  order: {
    heading: string;
    company: string;
    locations: string;
    newLocations: string;
    contract: string;
    contractValue: (months: number) => string;
    monthlyFee: string;
    monthlyStarts: string;
  };
  signInLink: {
    /** Under a button that carries a one-time sign-in link, in the welcome email. */
    once: string;
    /** When no one-time link could be made: sign in with this address. */
    withEmail: (email: string) => string;
    /** Under a one-time link button, for someone who already signs in. */
    onceShort: string;
    /** No one-time link, for someone who already signs in. */
    usual: string;
  };

  welcome: {
    subject: string;
    preview: string;
    heading: string;
    intro: (company: string) => string;
    button: string;
    stepsHeading: string;
    /** [title, detail] for each first step, as the home page's Getting started checklist says them. */
    steps: (locations: number) => [string, string][];
    checklist: string;
  };
  moreLocations: {
    subject: (n: number) => string;
    preview: (n: number) => string;
    heading: (n: number) => string;
    intro: (company: string, n: number) => string;
    button: (n: number) => string;
    stepsHeading: (n: number) => string;
    steps: (n: number) => [string, string][];
  };
  overdue: {
    subject: (days: string) => string;
    preview: (days: string) => string;
    heading: (days: string) => string;
    couldNot: (amount: string, company: string) => string;
    willStop: (days: string) => string;
    whatStops: string;
    amountDue: string;
    payBy: string;
    pay: string;
    note: string;
  };
  paused: {
    subject: string;
    preview: string;
    heading: string;
    body: string;
    back: string;
    amountDue: string;
    pay: string;
    open: string;
    mistake: string;
  };
  term: {
    tell: (email: string) => string;
    headsUp: TermEmail;
    lastCall: TermEmail;
    renewed: TermEmail;
  };
  unfinished: {
    subject: string;
    preview: string;
    heading: string;
    started: (company: string) => string;
    ifStill: string;
    button: string;
    onlyOnce: string;
  };
  quote: {
    subject: string;
    preview: string;
    heading: string;
    intro: string;
    setup: (n: number, each: string) => string;
    oneTime: (total: string) => string;
    monthly: string;
    monthlyValue: (perMonth: string) => string;
    term: string;
    termValue: (months: number) => string;
    assisted: string;
    assistedValue: string;
    due: string;
    button: string;
    note: string;
  };
}
