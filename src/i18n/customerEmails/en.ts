import type { CustomerWords } from './types';

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const en: CustomerWords = {
  hello: (first) => (first ? `Hi ${first},` : 'Hello,'),
  team: 'The Bergeron Maps team',
  welcomeAboard: 'Welcome aboard,',
  thanks: 'Thank you,',
  helpHeading: 'We are here to help',
  helpBody: (phone, email) => `Call us at ${phone}, email ${email}, or reply to this email.`,
  helpNoReply: (phone, email) => `Call us at ${phone} or email ${email}.`,
  days: (n) => `${n} ${s(n, 'day', 'days')}`,
  locations: (n) => `${n} ${s(n, 'location', 'locations')}`,
  perMonth: (amount) => `${amount} a month`,

  order: {
    heading: 'Your order',
    company: 'Company',
    locations: 'Locations',
    newLocations: 'New locations',
    contract: 'Contract',
    contractValue: (m) => `${m} months, paid monthly`,
    monthlyFee: 'Monthly fee',
    monthlyStarts: 'Starts 30 days after your payment',
  },
  signInLink: {
    once: 'This button signs you in once, within an hour. After that, sign in with this email address and we send you a new link. There is no password to remember.',
    withEmail: (email) =>
      `Sign in with this email address (${email}) and we send you a sign-in link. There is no password to remember.`,
    onceShort: 'This button signs you in once, within an hour. After that, sign in as usual.',
    usual: 'Sign in with the email address you use for Bergeron Maps.',
  },

  welcome: {
    subject: 'Welcome to Bergeron Maps',
    preview: 'Your account is open. Here are your first steps.',
    heading: 'Welcome to Bergeron Maps',
    intro: (company) => `Thank you for choosing Bergeron Maps. The account for ${company} is open and ready for you.`,
    button: 'Sign in and get started',
    stepsHeading: 'Your first steps',
    steps: (n) => [
      [`Name your company and your ${s(n, 'location', 'locations')}`, 'Add each site’s name and address.'],
      [
        'Build your first map',
        'Answer four questions and we lay out the rows, or start from a photo of your hand-drawn sketch.',
      ],
      ['Publish it', 'Your changes stay in draft until you publish.'],
      ['Print QR signs', 'Print one for each floor. Visitors scan it to open your map.'],
      ['Give your team access', 'Share your site code, or add managers by email.'],
    ],
    checklist:
      'A checklist on your home page takes you through each step. Short training videos are under Training in the side bar.',
  },
  moreLocations: {
    subject: (n) =>
      n === 1 ? 'Your new Bergeron Maps location is ready' : `Your ${n} new Bergeron Maps locations are ready`,
    preview: (n) => `Thank you for your order. Here is how to add ${s(n, 'it', 'them')}.`,
    heading: (n) => (n === 1 ? 'Your new location is ready' : `Your ${n} new locations are ready`),
    intro: (company, n) =>
      `Thank you for growing with Bergeron Maps. ${company} now has room for ${n} more ${s(n, 'location', 'locations')}.`,
    button: (n) => s(n, 'Add your new location', 'Add your new locations'),
    stepsHeading: (n) => s(n, 'How to add it', 'How to add them'),
    steps: (n) => [
      ['Open Sites & people', 'It is in the side bar.'],
      ['Click Add site', `Give ${s(n, 'it', 'each one')} a name and an address.`],
      ['Build the map and publish it', 'Then print QR signs for each floor.'],
    ],
  },
  overdue: {
    subject: (days) => `Payment overdue: ${days} left before your Bergeron Maps service stops`,
    preview: (days) => `Pay within ${days} to keep your maps working.`,
    heading: (days) => `Payment overdue: ${days} left`,
    couldNot: (amount, company) =>
      `We could not collect the monthly payment of ${amount} for the Bergeron Maps service of ${company}.`,
    willStop: (days) => `If it isn’t paid within ${days}, your service will stop.`,
    whatStops:
      'Your team won’t be able to open your maps, and your public map links won’t work, until the payment goes through. Nothing is deleted.',
    amountDue: 'Amount due',
    payBy: 'Pay by',
    pay: 'Pay now',
    note: 'You can pay with a different card on that page. Already paid? Thank you, you can ignore this email.',
  },
  paused: {
    subject: 'Your Bergeron Maps service is paused',
    preview: 'Your maps are off until the payment goes through. Nothing has been deleted.',
    heading: 'Your Bergeron Maps service is paused',
    body: 'We could not collect your payment, so your service is paused: your team can’t open your maps, and your public map links don’t work. Nothing has been deleted.',
    back: 'Everything comes back as soon as the payment goes through.',
    amountDue: 'Amount due',
    pay: 'Pay now',
    open: 'Open Bergeron Maps',
    mistake: 'Think this is a mistake? Reply to this email.',
  },
  term: {
    tell: (email) => `Reply to this email or write to ${email}.`,
    headsUp: {
      subject: (f) => `Your Bergeron Maps term ends on ${f.ends}`,
      heading: (f) => `Your term ends in ${f.daysLeft} days`,
      lines: (f) => [
        `The ${f.months}-month term for ${f.company} (${f.where}) ends on <strong>${f.ends}</strong>.`,
        `It renews automatically for another ${f.months} months at the same price, ${f.price}. You don’t need to do anything.`,
        `If you don’t want it to renew, tell us by <strong>${f.noticeBy}</strong>. ${f.tell}`,
      ],
    },
    lastCall: {
      subject: (f) => `Last reminder: your Bergeron Maps term renews on ${f.ends}`,
      heading: (f) => `Your term renews in ${f.daysLeft} days`,
      lines: (f) => [
        `The ${f.months}-month term for ${f.company} (${f.where}) ends on <strong>${f.ends}</strong>. A new ${f.months}-month term then starts automatically, at ${f.price}.`,
        `If you don’t want it to renew, tell us by <strong>${f.noticeBy}</strong>, ${f.daysToNotice} ${s(f.daysToNotice, 'day', 'days')} from now. ${f.tell}`,
        'If you want to keep your maps, you don’t need to do anything.',
      ],
    },
    renewed: {
      subject: () => 'Your Bergeron Maps term has renewed',
      heading: () => 'Your term has renewed',
      lines: (f) => [
        `A new ${f.months}-month term for ${f.company} (${f.where}) started on ${f.begins}. It ends on <strong>${f.ends}</strong>.`,
        `The price stays ${f.price}. Each monthly invoice shows how many months of the term are left.`,
        'Thank you for staying with us.',
      ],
    },
  },
  unfinished: {
    subject: 'Your Bergeron Maps order isn’t finished',
    preview: 'Nothing was charged. Your choices are saved.',
    heading: 'Your order isn’t finished',
    started: (company) =>
      `You started an order${company ? ` for ${company}` : ''} on bergeronmaps.com but didn’t finish paying, so nothing was charged.`,
    ifStill: 'If you still want your map, the button below opens the order with your choices filled in.',
    button: 'Finish your order',
    onlyOnce: 'This is the only reminder we’ll send about this order.',
  },
  quote: {
    subject: 'Your Bergeron Maps quote',
    preview: 'Here is the quote you asked for, with a link to order.',
    heading: 'Your Bergeron Maps quote',
    intro: 'Here is the quote you asked for on bergeronmaps.com.',
    setup: (n, each) => (n === 1 ? 'Setup, 1 location' : `Setup, ${n} locations at ${each} each`),
    oneTime: (total) => `${total} one-time`,
    monthly: 'Monthly service',
    monthlyValue: (perMonth) => `${perMonth}, starting 30 days after setup is paid`,
    term: 'Term',
    termValue: (m) => `${m} months`,
    assisted: 'Assisted setup',
    assistedValue: 'Included: we help build your first maps',
    due: 'Due when you order',
    button: 'Open this order',
    note: 'The button opens the order with these choices, ready to pay.',
  },
};
