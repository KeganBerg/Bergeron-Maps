import type { CustomerWords } from './types';

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);
// French puts a no-break space before : ? ! (see emails.ts).
const nb = ' ';

export const fr: CustomerWords = {
  hello: (first) => (first ? `Bonjour ${first},` : 'Bonjour,'),
  team: 'L’équipe Bergeron Maps',
  welcomeAboard: 'Bienvenue parmi nous,',
  thanks: 'Merci,',
  helpHeading: 'Nous sommes là pour vous aider',
  helpBody: (phone, email) => `Appelez-nous au ${phone}, écrivez à ${email} ou répondez à ce courriel.`,
  helpNoReply: (phone, email) => `Appelez-nous au ${phone} ou écrivez à ${email}.`,
  days: (n) => `${n} ${s(n, 'jour', 'jours')}`,
  locations: (n) => `${n} ${s(n, 'emplacement', 'emplacements')}`,
  perMonth: (amount) => `${amount} par mois`,

  order: {
    heading: 'Votre commande',
    company: 'Entreprise',
    locations: 'Emplacements',
    newLocations: 'Nouveaux emplacements',
    contract: 'Contrat',
    contractValue: (m) => `${m} mois, payé chaque mois`,
    monthlyFee: 'Frais mensuels',
    monthlyStarts: 'À partir de 30 jours après votre paiement',
  },
  signInLink: {
    once: 'Ce bouton vous connecte une seule fois, dans l’heure. Ensuite, connectez-vous avec cette adresse et nous vous envoyons un nouveau lien. Aucun mot de passe à retenir.',
    withEmail: (email) =>
      `Connectez-vous avec cette adresse (${email}) et nous vous envoyons un lien de connexion. Aucun mot de passe à retenir.`,
    onceShort: 'Ce bouton vous connecte une seule fois, dans l’heure. Ensuite, connectez-vous comme d’habitude.',
    usual: 'Connectez-vous avec l’adresse que vous utilisez pour Bergeron Maps.',
  },

  welcome: {
    subject: 'Bienvenue chez Bergeron Maps',
    preview: 'Votre compte est ouvert. Voici vos premières étapes.',
    heading: 'Bienvenue chez Bergeron Maps',
    intro: (company) => `Merci d’avoir choisi Bergeron Maps. Le compte de ${company} est ouvert et prêt pour vous.`,
    button: 'Se connecter et commencer',
    stepsHeading: 'Vos premières étapes',
    steps: (n) => [
      [
        `Nommez votre entreprise et ${s(n, 'votre emplacement', 'vos emplacements')}`,
        'Ajoutez le nom et l’adresse de chaque site.',
      ],
      [
        'Créez votre première carte',
        'Répondez à quatre questions et nous plaçons les rangées, ou partez d’une photo de votre croquis à la main.',
      ],
      ['Publiez-la', 'Vos modifications restent en brouillon tant que vous ne publiez pas.'],
      [
        'Imprimez les affiches QR',
        'Imprimez-en une pour chaque étage. Les visiteurs la scannent pour ouvrir votre carte.',
      ],
      ['Donnez accès à votre équipe', 'Partagez le code du site, ou ajoutez des gestionnaires par courriel.'],
    ],
    checklist:
      'Une liste sur votre page d’accueil vous guide à chaque étape. De courtes vidéos de formation se trouvent dans Formation, dans la barre latérale.',
  },
  moreLocations: {
    subject: (n) =>
      n === 1
        ? 'Votre nouvel emplacement Bergeron Maps est prêt'
        : `Vos ${n} nouveaux emplacements Bergeron Maps sont prêts`,
    preview: (n) => `Merci pour votre commande. Voici comment ${s(n, 'l’ajouter', 'les ajouter')}.`,
    heading: (n) => (n === 1 ? 'Votre nouvel emplacement est prêt' : `Vos ${n} nouveaux emplacements sont prêts`),
    intro: (company, n) =>
      `Merci de grandir avec Bergeron Maps. ${company} a maintenant de la place pour ${n} ${s(n, 'emplacement de plus', 'emplacements de plus')}.`,
    button: (n) => s(n, 'Ajouter votre nouvel emplacement', 'Ajouter vos nouveaux emplacements'),
    stepsHeading: (n) => s(n, 'Comment l’ajouter', 'Comment les ajouter'),
    steps: (n) => [
      ['Ouvrez Sites et personnes', 'C’est dans la barre latérale.'],
      ['Cliquez sur Ajouter un site', `Donnez ${s(n, 'lui', 'à chacun')} un nom et une adresse.`],
      ['Créez la carte et publiez-la', 'Puis imprimez les affiches QR pour chaque étage.'],
    ],
  },
  overdue: {
    subject: (days) => `Paiement en retard${nb}: plus que ${days} avant l’arrêt de votre service Bergeron Maps`,
    preview: (days) => `Payez d’ici ${days} pour que vos cartes restent accessibles.`,
    heading: (days) => `Paiement en retard${nb}: plus que ${days}`,
    couldNot: (amount, company) =>
      `Nous n’avons pas pu prélever le paiement mensuel de ${amount} pour le service Bergeron Maps de ${company}.`,
    willStop: (days) => `S’il n’est pas payé d’ici ${days}, votre service s’arrêtera.`,
    whatStops:
      'Votre équipe ne pourra plus ouvrir vos cartes et vos liens publics ne fonctionneront plus jusqu’au paiement. Rien n’est supprimé.',
    amountDue: 'Montant dû',
    payBy: 'À payer avant le',
    pay: 'Payer maintenant',
    note: `Vous pouvez payer avec une autre carte sur cette page. Déjà payé${nb}? Merci, vous pouvez ignorer ce courriel.`,
  },
  paused: {
    subject: 'Votre service Bergeron Maps est suspendu',
    preview: 'Vos cartes sont coupées jusqu’au paiement. Rien n’a été supprimé.',
    heading: 'Votre service Bergeron Maps est suspendu',
    body: `Nous n’avons pas pu prélever votre paiement, votre service est donc suspendu${nb}: votre équipe ne peut pas ouvrir vos cartes et vos liens publics ne fonctionnent pas. Rien n’a été supprimé.`,
    back: 'Tout revient dès que le paiement passe.',
    amountDue: 'Montant dû',
    pay: 'Payer maintenant',
    open: 'Ouvrir Bergeron Maps',
    mistake: `Vous pensez que c’est une erreur${nb}? Répondez à ce courriel.`,
  },
  term: {
    tell: (email) => `Répondez à ce courriel ou écrivez à ${email}.`,
    headsUp: {
      subject: (f) => `Votre durée Bergeron Maps se termine le ${f.ends}`,
      heading: (f) => `Votre durée se termine dans ${f.daysLeft} jours`,
      lines: (f) => [
        `La durée de ${f.months} mois de ${f.company} (${f.where}) se termine le <strong>${f.ends}</strong>.`,
        `Elle se renouvelle automatiquement pour ${f.months} mois de plus au même prix, ${f.price}. Vous n’avez rien à faire.`,
        `Si vous ne voulez pas la renouveler, dites-le-nous avant le <strong>${f.noticeBy}</strong>. ${f.tell}`,
      ],
    },
    lastCall: {
      subject: (f) => `Dernier rappel${nb}: votre durée Bergeron Maps se renouvelle le ${f.ends}`,
      heading: (f) => `Votre durée se renouvelle dans ${f.daysLeft} jours`,
      lines: (f) => [
        `La durée de ${f.months} mois de ${f.company} (${f.where}) se termine le <strong>${f.ends}</strong>. Une nouvelle durée de ${f.months} mois commence alors automatiquement, à ${f.price}.`,
        `Si vous ne voulez pas la renouveler, dites-le-nous avant le <strong>${f.noticeBy}</strong>, dans ${f.daysToNotice} ${s(f.daysToNotice, 'jour', 'jours')}. ${f.tell}`,
        'Si vous voulez garder vos cartes, vous n’avez rien à faire.',
      ],
    },
    renewed: {
      subject: () => 'Votre durée Bergeron Maps a été renouvelée',
      heading: () => 'Votre durée a été renouvelée',
      lines: (f) => [
        `Une nouvelle durée de ${f.months} mois pour ${f.company} (${f.where}) a commencé le ${f.begins}. Elle se termine le <strong>${f.ends}</strong>.`,
        `Le prix reste ${f.price}. Chaque facture mensuelle indique combien de mois il reste.`,
        'Merci de rester avec nous.',
      ],
    },
  },
  unfinished: {
    subject: 'Votre commande Bergeron Maps n’est pas terminée',
    preview: 'Rien n’a été prélevé. Vos choix sont gardés.',
    heading: 'Votre commande n’est pas terminée',
    started: (company) =>
      `Vous avez commencé une commande${company ? ` pour ${company}` : ''} sur bergeronmaps.com sans terminer le paiement, donc rien n’a été prélevé.`,
    ifStill: 'Si vous voulez toujours votre carte, le bouton ci-dessous ouvre la commande avec vos choix déjà remplis.',
    button: 'Terminer votre commande',
    onlyOnce: 'C’est le seul rappel que nous enverrons pour cette commande.',
  },
  quote: {
    subject: 'Votre devis Bergeron Maps',
    preview: 'Voici le devis demandé, avec un lien pour commander.',
    heading: 'Votre devis Bergeron Maps',
    intro: 'Voici le devis que vous avez demandé sur bergeronmaps.com.',
    setup: (n, each) =>
      n === 1 ? 'Mise en place, 1 emplacement' : `Mise en place, ${n} emplacements à ${each} chacun`,
    oneTime: (total) => `${total} une seule fois`,
    monthly: 'Service mensuel',
    monthlyValue: (perMonth) => `${perMonth}, à partir de 30 jours après le paiement de la mise en place`,
    term: 'Durée',
    termValue: (m) => `${m} mois`,
    assisted: 'Mise en place assistée',
    assistedValue: 'Incluse : nous vous aidons à créer vos premières cartes'.replace(' :', `${nb}:`),
    due: 'À payer à la commande',
    button: 'Ouvrir cette commande',
    note: 'Le bouton ouvre la commande avec ces choix, prête à payer.',
  },
};
