import type { CustomerWords } from './types';

export const tl: CustomerWords = {
  hello: (first) => (first ? `Hi ${first},` : 'Magandang araw,'),
  team: 'Ang team ng Bergeron Maps',
  welcomeAboard: 'Maligayang pagdating,',
  thanks: 'Salamat,',
  helpHeading: 'Nandito kami para tumulong',
  helpBody: (phone, email) => `Tawagan kami sa ${phone}, mag-email sa ${email}, o sagutin ang email na ito.`,
  helpNoReply: (phone, email) => `Tawagan kami sa ${phone} o mag-email sa ${email}.`,
  days: (n) => `${n} araw`,
  locations: (n) => `${n} lokasyon`,
  perMonth: (amount) => `${amount} bawat buwan`,

  order: {
    heading: 'Ang order mo',
    company: 'Kumpanya',
    locations: 'Mga lokasyon',
    newLocations: 'Mga bagong lokasyon',
    contract: 'Kontrata',
    contractValue: (m) => `${m} buwan, buwanang bayad`,
    monthlyFee: 'Buwanang bayad',
    monthlyStarts: 'Magsisimula 30 araw pagkatapos ng bayad mo',
  },
  signInLink: {
    once: 'Isang beses ka lang mai-sign in ng button na ito, sa loob ng isang oras. Pagkatapos noon, mag-sign in gamit ang email address na ito at padadalhan ka namin ng bagong link. Walang password na kailangang tandaan.',
    withEmail: (email) =>
      `Mag-sign in gamit ang email address na ito (${email}) at padadalhan ka namin ng sign-in link. Walang password na kailangang tandaan.`,
    onceShort:
      'Isang beses ka lang mai-sign in ng button na ito, sa loob ng isang oras. Pagkatapos noon, mag-sign in gaya ng dati.',
    usual: 'Mag-sign in gamit ang email address na ginagamit mo sa Bergeron Maps.',
  },

  welcome: {
    subject: 'Maligayang pagdating sa Bergeron Maps',
    preview: 'Bukas na ang account mo. Narito ang mga unang hakbang mo.',
    heading: 'Maligayang pagdating sa Bergeron Maps',
    intro: (company) =>
      `Salamat sa pagpili sa Bergeron Maps. Bukas na at handa na para sa iyo ang account ng ${company}.`,
    button: 'Mag-sign in at magsimula',
    stepsHeading: 'Ang mga unang hakbang mo',
    steps: () => [
      ['Pangalanan ang kumpanya at mga lokasyon mo', 'Idagdag ang pangalan at address ng bawat site.'],
      [
        'Gawin ang una mong mapa',
        'Sagutin ang apat na tanong at kami ang maglalatag ng mga hilera, o magsimula sa litrato ng iginuhit mong sketch.',
      ],
      ['I-publish ito', 'Draft lang ang mga pagbabago mo hanggang i-publish mo.'],
      [
        'Mag-print ng mga QR sign',
        'Mag-print ng isa para sa bawat palapag. Ini-scan ito ng mga bisita para buksan ang mapa mo.',
      ],
      ['Bigyan ng access ang team mo', 'Ibahagi ang code ng site, o magdagdag ng mga manager gamit ang email.'],
    ],
    checklist:
      'May checklist sa home page mo na gagabay sa bawat hakbang. Nasa Pagsasanay sa side bar ang maiikling training video.',
  },
  moreLocations: {
    subject: (n) =>
      n === 1
        ? 'Handa na ang bago mong lokasyon sa Bergeron Maps'
        : `Handa na ang ${n} bago mong lokasyon sa Bergeron Maps`,
    preview: () => 'Salamat sa order mo. Ganito ito idagdag.',
    heading: (n) => (n === 1 ? 'Handa na ang bago mong lokasyon' : `Handa na ang ${n} bago mong lokasyon`),
    intro: (company, n) =>
      `Salamat sa paglago kasama ang Bergeron Maps. May puwang na ang ${company} para sa ${n} pang lokasyon.`,
    button: () => 'Idagdag ang bagong lokasyon',
    stepsHeading: () => 'Paano ito idagdag',
    steps: () => [
      ['Buksan ang Mga site at tao', 'Nasa side bar ito.'],
      ['I-click ang Magdagdag ng site', 'Bigyan ang bawat isa ng pangalan at address.'],
      ['Gawin ang mapa at i-publish ito', 'Pagkatapos, mag-print ng mga QR sign para sa bawat palapag.'],
    ],
  },
  overdue: {
    subject: (days) => `Overdue ang bayad: ${days} na lang bago huminto ang Bergeron Maps service mo`,
    preview: (days) => `Magbayad sa loob ng ${days} para patuloy na gumana ang mga mapa mo.`,
    heading: (days) => `Overdue ang bayad: ${days} na lang`,
    couldNot: (amount, company) =>
      `Hindi namin nakolekta ang buwanang bayad na ${amount} para sa Bergeron Maps service ng ${company}.`,
    willStop: (days) => `Kung hindi ito mabayaran sa loob ng ${days}, hihinto ang service mo.`,
    whatStops:
      'Hindi mabubuksan ng team mo ang mga mapa, at hindi gagana ang mga public map link mo, hanggang pumasok ang bayad. Walang mabubura.',
    amountDue: 'Halagang dapat bayaran',
    payBy: 'Bayaran bago ang',
    pay: 'Magbayad ngayon',
    note: 'Puwede kang magbayad gamit ang ibang card sa page na iyon. Nakabayad ka na? Salamat, puwede mong balewalain ang email na ito.',
  },
  paused: {
    subject: 'Naka-pause ang Bergeron Maps service mo',
    preview: 'Naka-off ang mga mapa mo hanggang pumasok ang bayad. Walang nabura.',
    heading: 'Naka-pause ang Bergeron Maps service mo',
    body: 'Hindi namin nakolekta ang bayad mo, kaya naka-pause ang service mo: hindi mabuksan ng team mo ang mga mapa, at hindi gumagana ang mga public map link mo. Walang nabura.',
    back: 'Babalik ang lahat sa sandaling pumasok ang bayad.',
    amountDue: 'Halagang dapat bayaran',
    pay: 'Magbayad ngayon',
    open: 'Buksan ang Bergeron Maps',
    mistake: 'Sa tingin mo ay mali ito? Sagutin ang email na ito.',
  },
  term: {
    tell: (email) => `Sagutin ang email na ito o sumulat sa ${email}.`,
    headsUp: {
      subject: (f) => `Matatapos ang term mo sa Bergeron Maps sa ${f.ends}`,
      heading: (f) => `Matatapos ang term mo sa loob ng ${f.daysLeft} araw`,
      lines: (f) => [
        `Matatapos ang ${f.months}-buwang term ng ${f.company} (${f.where}) sa <strong>${f.ends}</strong>.`,
        `Awtomatiko itong mare-renew nang ${f.months} buwan pa sa parehong presyo, ${f.price}. Wala kang kailangang gawin.`,
        `Kung ayaw mong i-renew ito, sabihan kami bago ang <strong>${f.noticeBy}</strong>. ${f.tell}`,
      ],
    },
    lastCall: {
      subject: (f) => `Huling paalala: mare-renew ang term mo sa Bergeron Maps sa ${f.ends}`,
      heading: (f) => `Mare-renew ang term mo sa loob ng ${f.daysLeft} araw`,
      lines: (f) => [
        `Matatapos ang ${f.months}-buwang term ng ${f.company} (${f.where}) sa <strong>${f.ends}</strong>. Pagkatapos, awtomatikong magsisimula ang bagong ${f.months}-buwang term, sa ${f.price}.`,
        `Kung ayaw mong i-renew ito, sabihan kami bago ang <strong>${f.noticeBy}</strong>, ${f.daysToNotice} araw mula ngayon. ${f.tell}`,
        'Kung gusto mong panatilihin ang mga mapa mo, wala kang kailangang gawin.',
      ],
    },
    renewed: {
      subject: () => 'Na-renew na ang term mo sa Bergeron Maps',
      heading: () => 'Na-renew na ang term mo',
      lines: (f) => [
        `Nagsimula noong ${f.begins} ang bagong ${f.months}-buwang term ng ${f.company} (${f.where}). Matatapos ito sa <strong>${f.ends}</strong>.`,
        `Mananatiling ${f.price} ang presyo. Ipinapakita ng bawat buwanang invoice kung ilang buwan pa ang natitira sa term.`,
        'Salamat sa patuloy mong pagtitiwala sa amin.',
      ],
    },
  },
  unfinished: {
    subject: 'Hindi pa tapos ang order mo sa Bergeron Maps',
    preview: 'Walang siningil. Naka-save ang mga pinili mo.',
    heading: 'Hindi pa tapos ang order mo',
    started: (company) =>
      `Nagsimula ka ng order${company ? ` para sa ${company}` : ''} sa bergeronmaps.com pero hindi mo natapos ang bayad, kaya walang siningil.`,
    ifStill:
      'Kung gusto mo pa rin ang mapa mo, bubuksan ng button sa ibaba ang order na nakalagay na ang mga pinili mo.',
    button: 'Tapusin ang order mo',
    onlyOnce: 'Ito lang ang paalalang ipapadala namin tungkol sa order na ito.',
  },
  quote: {
    subject: 'Ang quote mo mula sa Bergeron Maps',
    preview: 'Narito ang quote na hiningi mo, may link para mag-order.',
    heading: 'Ang quote mo mula sa Bergeron Maps',
    intro: 'Narito ang quote na hiningi mo sa bergeronmaps.com.',
    setup: (n, each) => (n === 1 ? 'Setup, 1 lokasyon' : `Setup, ${n} lokasyon, ${each} bawat isa`),
    oneTime: (total) => `${total} isang beses`,
    monthly: 'Buwanang serbisyo',
    monthlyValue: (perMonth) => `${perMonth}, simula 30 araw pagkatapos mabayaran ang setup`,
    term: 'Term',
    termValue: (m) => `${m} buwan`,
    assisted: 'Tulong sa setup',
    assistedValue: 'Kasama: tutulungan ka naming gawin ang mga unang mapa mo',
    due: 'Babayaran sa pag-order',
    button: 'Buksan ang order na ito',
    note: 'Bubuksan ng button ang order na may mga piniling ito, handa nang bayaran.',
  },
};
