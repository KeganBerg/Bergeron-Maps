import type { CustomerWords } from './types';

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const ht: CustomerWords = {
  hello: (first) => (first ? `Bonjou ${first},` : 'Bonjou,'),
  team: 'Ekip Bergeron Maps',
  welcomeAboard: 'Byenveni,',
  thanks: 'Mèsi,',
  helpHeading: 'Nou la pou ede w',
  helpBody: (phone, email) => `Rele nou nan ${phone}, ekri nan ${email}, oswa reponn imèl sa a.`,
  helpNoReply: (phone, email) => `Rele nou nan ${phone} oswa ekri nan ${email}.`,
  days: (n) => `${n} jou`,
  locations: (n) => `${n} ${s(n, 'kote', 'kote')}`,
  perMonth: (amount) => `${amount} pa mwa`,

  order: {
    heading: 'Kòmand ou',
    company: 'Konpayi',
    locations: 'Kote',
    newLocations: 'Nouvo kote',
    contract: 'Kontra',
    contractValue: (m) => `${m} mwa, peye chak mwa`,
    monthlyFee: 'Frè chak mwa',
    monthlyStarts: 'Kòmanse 30 jou apre peman ou',
  },
  signInLink: {
    once: 'Bouton sa a konekte w yon sèl fwa, nan yon èdtan. Apre sa, konekte ak adrès imèl sa a epi n ap voye yon nouvo lyen ba ou. Pa gen modpas pou w sonje.',
    withEmail: (email) =>
      `Konekte ak adrès imèl sa a (${email}) epi n ap voye yon lyen pou konekte ba ou. Pa gen modpas pou w sonje.`,
    onceShort: 'Bouton sa a konekte w yon sèl fwa, nan yon èdtan. Apre sa, konekte jan ou konn fè a.',
    usual: 'Konekte ak adrès imèl ou itilize pou Bergeron Maps.',
  },

  welcome: {
    subject: 'Byenveni nan Bergeron Maps',
    preview: 'Kont ou louvri. Men premye etap ou yo.',
    heading: 'Byenveni nan Bergeron Maps',
    intro: (company) => `Mèsi paske ou chwazi Bergeron Maps. Kont ${company} louvri e li pare pou ou.`,
    button: 'Konekte epi kòmanse',
    stepsHeading: 'Premye etap ou yo',
    steps: () => [
      ['Bay konpayi ou ak kote ou yo yon non', 'Ajoute non ak adrès chak sit.'],
      ['Fè premye kat ou', 'Reponn kat kesyon epi n ap mete ranje yo, oswa kòmanse ak yon foto desen ou fè alamen.'],
      ['Pibliye l', 'Chanjman ou yo rete kòm bouyon jiskaske ou pibliye.'],
      ['Enprime afich QR', 'Enprime youn pou chak etaj. Vizitè yo eskane l pou yo louvri kat ou.'],
      ['Bay ekip ou aksè', 'Pataje kòd sit la, oswa ajoute manadjè pa imèl.'],
    ],
    checklist:
      'Yon lis sou paj dakèy ou ap mennen w nan chak etap. Gen ti videyo fòmasyon nan Fòmasyon, nan ba bò kote a.',
  },
  moreLocations: {
    subject: (n) => (n === 1 ? 'Nouvo kote Bergeron Maps ou a pare' : `${n} nouvo kote Bergeron Maps ou yo pare`),
    preview: () => 'Mèsi pou kòmand ou. Men kijan pou w ajoute yo.',
    heading: (n) => (n === 1 ? 'Nouvo kote ou a pare' : `${n} nouvo kote ou yo pare`),
    intro: (company, n) =>
      `Mèsi paske w ap grandi ak Bergeron Maps. Kounye a ${company} gen plas pou ${n} kote anplis.`,
    button: (n) => s(n, 'Ajoute nouvo kote ou a', 'Ajoute nouvo kote ou yo'),
    stepsHeading: () => 'Kijan pou w ajoute yo',
    steps: () => [
      ['Louvri Sit ak moun', 'Li nan ba bò kote a.'],
      ['Klike sou Ajoute sit', 'Bay chak kote yon non ak yon adrès.'],
      ['Fè kat la epi pibliye l', 'Apre sa, enprime afich QR pou chak etaj.'],
    ],
  },
  overdue: {
    subject: (days) => `Peman an an reta: rete ${days} anvan sèvis Bergeron Maps ou a kanpe`,
    preview: (days) => `Peye nan ${days} pou kat ou yo kontinye mache.`,
    heading: (days) => `Peman an an reta: rete ${days}`,
    couldNot: (amount, company) => `Nou pa t ka touche peman chak mwa ${amount} pou sèvis Bergeron Maps ${company}.`,
    willStop: (days) => `Si li pa peye nan ${days}, sèvis ou a ap kanpe.`,
    whatStops:
      'Ekip ou p ap ka louvri kat ou yo, e lyen piblik kat ou yo p ap mache, jiskaske peman an pase. Anyen pa efase.',
    amountDue: 'Kantite pou peye',
    payBy: 'Peye anvan',
    pay: 'Peye kounye a',
    note: 'Ou ka peye ak yon lòt kat sou paj sa a. Ou deja peye? Mèsi, ou ka inyore imèl sa a.',
  },
  paused: {
    subject: 'Sèvis Bergeron Maps ou a an poz',
    preview: 'Kat ou yo etenn jiskaske peman an pase. Anyen pa efase.',
    heading: 'Sèvis Bergeron Maps ou a an poz',
    body: 'Nou pa t ka touche peman ou, kidonk sèvis ou a an poz: ekip ou pa ka louvri kat ou yo, e lyen piblik kat ou yo pa mache. Anyen pa efase.',
    back: 'Tout bagay ap tounen kou peman an pase.',
    amountDue: 'Kantite pou peye',
    pay: 'Peye kounye a',
    open: 'Louvri Bergeron Maps',
    mistake: 'Ou panse se yon erè? Reponn imèl sa a.',
  },
  term: {
    tell: (email) => `Reponn imèl sa a oswa ekri nan ${email}.`,
    headsUp: {
      subject: (f) => `Peryòd Bergeron Maps ou a fini ${f.ends}`,
      heading: (f) => `Peryòd ou a fini nan ${f.daysLeft} jou`,
      lines: (f) => [
        `Peryòd ${f.months} mwa ${f.company} (${f.where}) fini <strong>${f.ends}</strong>.`,
        `Li renouvle otomatikman pou ${f.months} lòt mwa nan menm pri a, ${f.price}. Ou pa bezwen fè anyen.`,
        `Si ou pa vle li renouvle, di nou anvan <strong>${f.noticeBy}</strong>. ${f.tell}`,
      ],
    },
    lastCall: {
      subject: (f) => `Dènye rapèl: peryòd Bergeron Maps ou a renouvle ${f.ends}`,
      heading: (f) => `Peryòd ou a renouvle nan ${f.daysLeft} jou`,
      lines: (f) => [
        `Peryòd ${f.months} mwa ${f.company} (${f.where}) fini <strong>${f.ends}</strong>. Apre sa, yon nouvo peryòd ${f.months} mwa kòmanse otomatikman, a ${f.price}.`,
        `Si ou pa vle li renouvle, di nou anvan <strong>${f.noticeBy}</strong>, nan ${f.daysToNotice} jou. ${f.tell}`,
        'Si ou vle kenbe kat ou yo, ou pa bezwen fè anyen.',
      ],
    },
    renewed: {
      subject: () => 'Peryòd Bergeron Maps ou a renouvle',
      heading: () => 'Peryòd ou a renouvle',
      lines: (f) => [
        `Yon nouvo peryòd ${f.months} mwa pou ${f.company} (${f.where}) kòmanse ${f.begins}. Li fini <strong>${f.ends}</strong>.`,
        `Pri a rete ${f.price}. Chak fakti chak mwa montre konbyen mwa ki rete nan peryòd la.`,
        'Mèsi paske ou rete avèk nou.',
      ],
    },
  },
  unfinished: {
    subject: 'Kòmand Bergeron Maps ou a poko fini',
    preview: 'Nou pa touche anyen. Chwa ou yo anrejistre.',
    heading: 'Kòmand ou a poko fini',
    started: (company) =>
      `Ou te kòmanse yon kòmand${company ? ` pou ${company}` : ''} sou bergeronmaps.com men ou pa t fin peye, kidonk nou pa touche anyen.`,
    ifStill: 'Si ou toujou vle kat ou, bouton anba a louvri kòmand lan ak chwa ou yo deja ranpli.',
    button: 'Fini kòmand ou',
    onlyOnce: 'Se sèl rapèl n ap voye pou kòmand sa a.',
  },
  quote: {
    subject: 'Pri Bergeron Maps ou mande a',
    preview: 'Men pri ou te mande a, ak yon lyen pou kòmande.',
    heading: 'Pri Bergeron Maps ou mande a',
    intro: 'Men pri ou te mande sou bergeronmaps.com.',
    setup: (n, each) => (n === 1 ? 'Enstalasyon, 1 kote' : `Enstalasyon, ${n} kote a ${each} chak`),
    oneTime: (total) => `${total} yon sèl fwa`,
    monthly: 'Sèvis chak mwa',
    monthlyValue: (perMonth) => `${perMonth}, apati 30 jou apre enstalasyon an fin peye`,
    term: 'Peryòd',
    termValue: (m) => `${m} mwa`,
    assisted: 'Èd pou enstalasyon',
    assistedValue: 'Enkli: n ap ede w fè premye kat ou yo',
    due: 'Pou peye lè w kòmande',
    button: 'Louvri kòmand sa a',
    note: 'Bouton an louvri kòmand lan ak chwa sa yo, pare pou peye.',
  },
};
