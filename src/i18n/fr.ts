import type { Messages } from './en';
import { SYMBOLS } from './symbols/fr';
import { joinWith } from '../model/words';
import { SUPPORT_EMAIL } from '../support';

/**
 * French, in the North American usage most French speakers in the US know
 * (Canadian French: "stationnement", "courriel", "autobus"), which readers from
 * France, Haiti and Africa also understand. Always "vous". Machine-drafted: a native speaker should review it before it's
 * promised to customers (see docs/LANGUAGES.md).
 *
 * French puts a no-break space (\u00a0) before : ? and ! and inside « », so the
 * mark never wraps onto a line of its own. Names from the map follow words that
 * don't change before a vowel ("jusqu’à", "vers"), since "de" + "Entrance"
 * would need "d’".
 */

const span = (a: string, b: string) => (a === b ? a : `${a} à ${b}`);
/** French uses the singular for 0 and 1. */
const one = (n: number) => n < 2;

export const fr: Messages = {
  words: {
    space: (label) => `Place ${label}`,
    spaceAlso: ['espace', 'stationnement'],
    searchSkip: ['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du'],
    noNumber: '(sans numéro)',
    spot: 'l’endroit choisi',
    symbol: (key) => SYMBOLS[key],
    place: 'Lieu',
    accessible: 'Accessible',
    accessibleAlso: ['handicapé', 'handicapés', 'handicap', 'PMR', 'fauteuil roulant'],
    goesTo: (floors) => `Mène à\u00a0: ${floors}`,
    walkTo: (place) => `Marchez jusqu’à ${place}`,
    goInside: (b) => `Entrez\u00a0: ${b}`,
    leave: (b) => `Sortez\u00a0: ${b}`,
    take: (name) => `Prenez ${name}`,
    takeTo: (name, way, floor) =>
      way === 'up'
        ? `Prenez ${name} pour monter jusqu’à ${floor}`
        : way === 'down'
          ? `Prenez ${name} pour descendre jusqu’à ${floor}`
          : `Prenez ${name} jusqu’à ${floor}`,
    wayTo: (way, floor) =>
      way === 'up' ? `Montez jusqu’à ${floor}` : way === 'down' ? `Descendez jusqu’à ${floor}` : `Rejoignez ${floor}`,
    places: 'Lieux',
    row: (a, b) => `Rangée\u00a0: places ${span(a, b)}`,
    parts: joinWith(', '),
    list: joinWith(', '),
    otherSpaces: (a, b) => `Autres places\u00a0: ${span(a, b)}`,
  },
  language: 'Langue',

  loading: 'Chargement…',
  loadingMap: 'Chargement de la carte…',
  tryAgain: 'Réessayer',
  allMaps: 'Toutes les cartes',
  mapGone: 'Cette carte n’est pas disponible. Elle a peut-être été supprimée.',
  notPublished:
    'Cette carte n’est pas encore publiée, ou elle a été retirée. Demandez à votre responsable de la publier.',
  loadFailed: 'Impossible de charger la dernière version de cette carte. Vérifiez votre connexion et réessayez.',
  mapUpdated: 'La carte a été mise à jour avec la dernière version publiée.',

  previewBanner: 'Aperçu\u00a0: voici ce que voient les employés.',
  backToEditing: 'Retour à la modification',
  backToEditor: 'Retour à l’éditeur',
  draftWhen: (floor, when) => `${floor}, brouillon du ${when}`,
  updatedWhen: (floor, when) => `${floor}, mis à jour le ${when}`,
  listButton: 'Liste des places et des lieux',
  listButtonTitle: 'Liste des places et des lieux de cet étage',
  refresh: 'Actualiser la carte',
  refreshTitle: 'Obtenir la dernière version',

  mapOf: (floor) => `Carte\u00a0: ${floor}. Utilisez la recherche pour trouver une place ou un lieu.`,
  showWholeFloor: 'Voir tout l’étage',
  notesButton: 'Vos notes',
  notesTitle: 'Notes',
  notesPlaceholder: 'Par exemple, le VIN d’une voiture à déplacer',
  notesPrivate: 'Enregistrées sur cet appareil seulement.',
  notesLimit: (n: number) => `Les notes peuvent compter jusqu’à ${n} caractères.`,
  notesErase: 'Effacer',
  notesEraseAsk: 'Voulez-vous vraiment effacer vos notes ?',
  yes: 'Oui',
  no: 'Non',
  youAreHere: 'Vous êtes ici',
  floorShown: (floor) => `Affiché\u00a0: ${floor}.`,
  floorShownWithRoute: (floor) => `Affiché\u00a0: ${floor}, avec l’itinéraire.`,

  searchPlaceholder: 'Trouver une place, p. ex. B16',
  searchLabel: 'Trouver une place de stationnement',
  searchResults: 'Résultats de la recherche',
  noMatchFor: (q) =>
    `Aucune place ni aucun lieu nommé «\u00a0${q}\u00a0» sur cette carte. Vérifiez le numéro et réessayez.`,
  noMatches: 'Aucun résultat',
  manyResults: (n) => `${n} résultats affichés. Précisez votre recherche pour en voir moins.`,
  results: (n) => (one(n) ? `${n} résultat` : `${n} résultats`),

  close: 'Fermer',
  goInside: 'Entrer',
  directions: 'Itinéraire',
  linkCopied: 'Lien copié',
  shareLinkTo: (name) => `Partager un lien vers ${name}`,
  shareThis: 'Partager un lien vers ce lieu',
  accessibleSpace: 'Place accessible',
  object: 'Élément',

  floors: 'Étages',
  outside: 'Extérieur',
  backOutsideTo: (floor) => `Retour à l’extérieur\u00a0: ${floor}`,
  allFloors: 'Tous les étages',
  allFloorsLabel: 'Vue de côté de tous les étages',
  allFloorsTitle: 'Voir tous les étages empilés, vus de côté',

  listOf: (floor) => `Places et lieux\u00a0: ${floor}`,
  listCount: (n) => `${n} ${one(n) ? 'élément' : 'éléments'}. Choisissez-en un pour le voir sur la carte.`,
  listEmpty: 'Rien n’a encore de nom à cet étage.',
  closeList: 'Fermer la liste',

  sideView: 'Vue de côté',
  sideViewOf: (building) => `${building}, vue de côté`,
  tapAFloor: 'Touchez un étage pour l’ouvrir.',
  closeSideView: 'Fermer la vue de côté',
  ramp: 'Rampe',
  stairs: 'Escalier',
  escalator: 'Escalier mécanique',
  elevator: 'Ascenseur',
  yourRoute: 'Votre itinéraire',
  noConnections: 'Aucune rampe, aucun escalier ni aucun ascenseur ne relie encore ces étages sur la carte.',
  shownNow: 'affiché maintenant',
  spaceCount: (n) => (one(n) ? `${n} place` : `${n} places`),
  open: (floor) => `Ouvrir\u00a0: ${floor}`,

  directionsTo: (place) => `Itinéraire vers ${place}`,
  whereFrom: 'D’où partez-vous\u00a0?',
  tapOnMap: 'Touchez l’endroit où vous êtes sur la carte',
  tapNow: 'Touchez l’endroit où vous êtes maintenant',
  whichFloor: 'À quel étage êtes-vous\u00a0?',
  tapOnFloor: (floor: string) => `Touchez l’endroit où vous êtes, ${floor}`,
  cancel: 'Annuler',
  to: (place) => `Vers ${place}`,
  finding: 'Recherche de l’itinéraire…',
  alreadyThere: 'Vous y êtes déjà.',
  noWay: (from, noStairs) =>
    `Aucun itinéraire${noStairs ? ' sans escalier' : ''} n’a été trouvé depuis ${from}. Il manque peut-être une porte, un passage piéton ou une liaison entre étages sur la carte. Demandez à votre responsable de la vérifier.`,
  changeStart: 'Changer le départ',
  allowStairs: 'Autoriser les escaliers',
  avoidStairs: 'Éviter les escaliers',
  closeDirections: 'Fermer l’itinéraire',
  // Feet stay feet: the map measures in feet, and "pi" is the abbreviation Canadian French uses.
  routeSummary: (feet, minutes, from) => `${feet}\u00a0pi, environ ${minutes}\u00a0min depuis ${from}`,
  walkLength: (floor, feet) => `${floor}, ${feet}\u00a0pi`,
  squeezed:
    'Aucun passage piéton n’est dessiné ici, cet itinéraire passe donc entre des voitures garées. Faites attention.',

  sayPick: (place) => `Itinéraire vers ${place}. D’où partez-vous\u00a0?`,
  sayTap: 'Touchez l’endroit où vous êtes sur la carte, ou choisissez Annuler pour choisir dans une liste.',
  sayNoWay: (place, from) => `Aucun itinéraire trouvé vers ${place} depuis ${from}.`,
  sayRoute: (place, feet, minutes, steps) =>
    `Itinéraire vers ${place}\u00a0: ${feet} ${one(feet) ? 'pied' : 'pieds'}, environ ${minutes} ${one(minutes) ? 'minute' : 'minutes'}, ${steps} ${one(steps) ? 'étape' : 'étapes'}.`,
  saySideView: (n) => `Vue de côté de ${n} ${one(n) ? 'étage' : 'étages'}. Choisissez un étage pour l’ouvrir.`,
  sayList: (floor) => `Liste des places et des lieux\u00a0: ${floor}.`,

  publicFailed: 'Impossible de charger cette carte. Vérifiez votre connexion et réessayez.',
  publicNone: 'Aucune carte publique à ce lien. Elle a peut-être été mise hors ligne, ou le lien a changé.',

  homeLabel: 'Accueil Bergeron Maps',
  finishTitle: 'Terminer la connexion',
  finishText: 'Connectez-vous à Bergeron Maps sur cet appareil.',
  signedInTitle: 'Connexion réussie',
  signedInElsewhere:
    'Bergeron Maps est ouvert dans l’onglet où vous avez demandé le courriel. Vous pouvez fermer cet onglet.',
  continueHere: 'Continuer dans cet onglet',
  signingIn: 'Connexion…',
  checkEmail: 'Consultez vos courriels',
  sentTo: ['Nous avons envoyé un lien et un code de connexion à ', '.'],
  code: 'Code',
  signIn: 'Se connecter',
  differentEmail: 'Utiliser une autre adresse',
  notInInbox:
    'Rien dans votre boîte de réception\u00a0? Vérifiez les courriels indésirables. Le lien et le code expirent dans une heure.',
  signInToSite: 'Connectez-vous pour ouvrir votre site',
  noPassword: 'Nous vous enverrons un lien de connexion par courriel. Aucun mot de passe n’est nécessaire.',
  workEmail: 'Courriel professionnel',
  sending: 'Envoi…',
  emailMeLink: 'Recevoir un lien de connexion par courriel',
  tryWithoutAccount: 'Essayer sans compte',
  enterEmail: 'Saisissez votre adresse courriel professionnelle.',
  enterCode: 'Saisissez le code reçu par courriel. Il compte 6 chiffres.',
  emailExample: 'nom@entreprise.com',
  signInProblem: (p) => {
    switch (p.kind) {
      case 'link':
        return 'Ce lien de connexion n’a pas fonctionné. Il a peut-être expiré ou déjà servi (certaines messageries professionnelles ouvrent les liens pour les analyser). Saisissez votre adresse pour recevoir un nouveau lien, ou tapez plutôt le code reçu par courriel.';
      case 'badCode':
        return 'Ce code n’a pas fonctionné. Comparez-le au courriel le plus récent (chaque nouveau courriel remplace le code précédent), ou demandez-en un nouveau.';
      case 'unavailable':
        return 'La connexion n’est pas disponible ici.';
      case 'tooMany':
        return 'Trop de courriels de connexion ont été envoyés. Attendez une minute et réessayez.';
      case 'wait':
        return `Un courriel de connexion vient d’être envoyé. Attendez ${p.seconds}\u00a0${one(p.seconds) ? 'seconde' : 'secondes'} avant d’en demander un autre.`;
      case 'sendFailed':
        return `Impossible d’envoyer le courriel de connexion pour le moment. Réessayez dans quelques minutes, ou écrivez à ${SUPPORT_EMAIL} si le problème persiste.`;
      case 'noAccount':
        return 'Cette adresse n’a pas encore de compte. Demandez à votre responsable ou à votre administrateur de l’ajouter.';
      case 'offline':
        return 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.';
      case 'other':
        return 'Un problème est survenu. Vérifiez votre connexion et réessayez.';
      case 'enterEmail':
        return fr.enterEmail;
      case 'enterCode':
        return fr.enterCode;
    }
  },

  // End User License Agreement and maintenance notice
  eulaTitle: 'Avant de commencer',
  eulaIntro:
    'Veuillez lire le Contrat de licence d’utilisateur final. Il explique comment vous pouvez utiliser Bergeron Maps et les cartes qu’il contient. Choisissez J’accepte pour continuer.',
  eulaChanged:
    'Le Contrat de licence d’utilisateur final a changé. Veuillez lire la nouvelle version. Choisissez J’accepte pour continuer à utiliser Bergeron Maps.',
  eulaRead: 'Lire le contrat',
  eulaEnglishOnly: 'Le contrat est en anglais.',
  eulaAgree: 'J’accepte',
  signOut: 'Se déconnecter',
  eulaFailed: 'Votre réponse n’a pas pu être enregistrée. Vérifiez votre connexion et réessayez.',
  easternTime: 'heure de l’Est',
  maintenanceSoon: (day: string, from: string, to: string) =>
    `Maintenance prévue\u00a0: ${day}, de ${from} à ${to}. Bergeron Maps pourrait être indisponible pendant ce temps.`,
  maintenanceNow: (to: string) =>
    `Maintenance en cours jusqu’à ${to}. Certaines fonctions pourraient ne pas marcher pendant un court moment.`,
  hideNotice: 'Masquer cet avis',
};
