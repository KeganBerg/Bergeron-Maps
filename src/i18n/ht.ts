import type { Messages } from './en';
import { SYMBOLS } from './symbols/ht';
import { SYMBOLS as FRENCH } from './symbols/fr';
import { joinWith } from '../model/words';
import { SUPPORT_EMAIL } from '../support';

/**
 * Haitian Creole, in the standard spelling taught in Haitian schools. Nouns don't
 * change for plurals ("1 plas", "5 plas"), and words like "la" and "yo" come after
 * the noun, so names from the map fit anywhere. Machine-drafted, and machine
 * translation is weaker for Haitian Creole than for the other languages: a native
 * speaker must review it before it's promised to customers (see docs/LANGUAGES.md).
 */

const span = (a: string, b: string) => (a === b ? a : `${a} jiska ${b}`);

export const ht: Messages = {
  words: {
    space: (label) => `Plas ${label}`,
    spaceAlso: ['espas'],
    searchSkip: ['la', 'a', 'an', 'lan', 'nan', 'yo'],
    noNumber: '(san nimewo)',
    spot: 'kote ou chwazi a',
    symbol: (key) => SYMBOLS[key],
    // Many Haitians also read French, the other official language, and may search in it.
    searchAlso: (key) => FRENCH[key],
    place: 'Kote',
    accessible: 'Aksesib',
    accessibleAlso: ['andikape', 'chèz woulant'],
    goesTo: (floors) => `Ale nan: ${floors}`,
    walkTo: (place) => `Mache jiska ${place}`,
    goInside: (b) => `Antre nan ${b}`,
    leave: (b) => `Soti nan ${b}`,
    take: (name) => `Pran ${name}`,
    takeTo: (name, way, floor) =>
      way === 'up'
        ? `Pran ${name} pou monte jiska ${floor}`
        : way === 'down'
          ? `Pran ${name} pou desann jiska ${floor}`
          : `Pran ${name} pou ale jiska ${floor}`,
    wayTo: (way, floor) =>
      way === 'up' ? `Monte jiska ${floor}` : way === 'down' ? `Desann jiska ${floor}` : `Ale jiska ${floor}`,
    places: 'Kote yo',
    row: (a, b) => `Ranje: plas ${span(a, b)}`,
    parts: joinWith(', '),
    list: joinWith(', '),
    otherSpaces: (a, b) => `Lòt plas: ${span(a, b)}`,
  },
  language: 'Lang',

  loading: 'Ap chaje…',
  loadingMap: 'Kat la ap chaje…',
  tryAgain: 'Eseye ankò',
  allMaps: 'Tout kat yo',
  mapGone: 'Kat sa a pa disponib. Petèt yo efase l.',
  notPublished: 'Kat sa a poko pibliye, oswa yo retire l. Mande manadjè ou pou l pibliye l.',
  loadFailed: 'Nou pa t ka chaje dènye vèsyon kat sa a. Verifye koneksyon ou epi eseye ankò.',
  mapUpdated: 'Kat la mete ajou ak dènye vèsyon ki pibliye a.',

  previewBanner: 'Apèsi: men sa anplwaye yo wè.',
  backToEditing: 'Retounen nan modifikasyon',
  backToEditor: 'Retounen nan editè a',
  draftWhen: (floor, when) => `${floor}, bouyon ${when}`,
  updatedWhen: (floor, when) => `${floor}, mete ajou ${when}`,
  listButton: 'Lis plas ak kote yo',
  listButtonTitle: 'Lis plas ak kote ki sou etaj sa a',
  refresh: 'Rafrechi kat la',
  refreshTitle: 'Pran dènye vèsyon an',

  mapOf: (floor) => `Kat: ${floor}. Sèvi ak rechèch la pou jwenn yon plas oswa yon kote.`,
  showWholeFloor: 'Montre tout etaj la',
  notesButton: 'Nòt ou yo',
  notesTitle: 'Nòt',
  notesPlaceholder: 'Pa egzanp, VIN yon machin ou bezwen deplase',
  notesPrivate: 'Yo sove sou aparèy sa a sèlman.',
  notesLimit: (n: number) => `Nòt yo ka gen jiska ${n} karaktè.`,
  notesErase: 'Efase',
  notesEraseAsk: 'Èske ou sèten ou vle efase nòt ou yo?',
  yes: 'Wi',
  no: 'Non',
  youAreHere: 'Ou isit la',
  floorShown: (floor) => `${floor} parèt sou ekran an.`,
  floorShownWithRoute: (floor) => `${floor} parèt sou ekran an, ak wout la.`,

  searchPlaceholder: 'Chèche yon plas, tankou B16',
  searchLabel: 'Chèche yon plas pakin',
  searchResults: 'Rezilta rechèch la',
  noMatchFor: (q) => `Pa gen okenn plas ni kote ki rele “${q}” sou kat sa a. Verifye nimewo a epi eseye ankò.`,
  noMatches: 'Pa gen rezilta',
  manyResults: (n) => `${n} rezilta parèt. Tape plis pou w jwenn mwens rezilta.`,
  results: (n) => `${n} rezilta`,

  close: 'Fèmen',
  goInside: 'Antre',
  directions: 'Direksyon',
  linkCopied: 'Lyen an kopye',
  shareLinkTo: (name) => `Pataje yon lyen pou ${name}`,
  shareThis: 'Pataje yon lyen pou kote sa a',
  accessibleSpace: 'Plas aksesib',
  object: 'Eleman',

  floors: 'Etaj yo',
  outside: 'Deyò',
  backOutsideTo: (floor) => `Retounen deyò: ${floor}`,
  allFloors: 'Tout etaj yo',
  allFloorsLabel: 'Vi sou kote tout etaj yo',
  allFloorsTitle: 'Wè tout etaj yo youn sou lòt, sou kote',

  listOf: (floor) => `Plas ak kote: ${floor}`,
  listCount: (n) => `${n} eleman. Chwazi youn pou w wè l sou kat la.`,
  listEmpty: 'Poko gen anyen ki gen non sou etaj sa a.',
  closeList: 'Fèmen lis la',

  sideView: 'Vi sou kote',
  sideViewOf: (building) => `${building}, vi sou kote`,
  tapAFloor: 'Touche yon etaj pou w louvri l.',
  closeSideView: 'Fèmen vi sou kote a',
  ramp: 'Ranp',
  stairs: 'Eskalye',
  escalator: 'Eskalatè',
  elevator: 'Asansè',
  yourRoute: 'Wout ou',
  noConnections: 'Poko gen ranp, eskalye oswa asansè ki konekte etaj sa yo sou kat la.',
  shownNow: 'sou ekran an kounye a',
  spaceCount: (n) => `${n} plas`,
  open: (floor) => `Louvri: ${floor}`,

  directionsTo: (place) => `Direksyon pou ${place}`,
  whereFrom: 'Ki kote w ap soti?',
  tapOnMap: 'Touche kote ou ye a sou kat la',
  tapNow: 'Touche kote ou ye kounye a',
  whichFloor: 'Ki etaj ou ye?',
  tapOnFloor: (floor: string) => `Touche kote ou ye a sou ${floor}`,
  cancel: 'Anile',
  to: (place) => `Kote w prale: ${place}`,
  finding: 'Ap chèche wout la…',
  alreadyThere: 'Ou deja la.',
  noWay: (from, noStairs) =>
    `Nou pa jwenn okenn wout${noStairs ? ' san eskalye' : ''} apati ${from}. Petèt kat la manke yon pòt, yon pasaj pyeton oswa yon koneksyon ant etaj. Mande manadjè ou pou l verifye l.`,
  changeStart: 'Chanje pwen depa a',
  allowStairs: 'Pèmèt eskalye',
  avoidStairs: 'Evite eskalye',
  closeDirections: 'Fèmen direksyon yo',
  // Feet stay feet: the map measures in feet.
  routeSummary: (feet, minutes, from) => `${feet} pye, anviwon ${minutes} min apati ${from}`,
  walkLength: (floor, feet) => `${floor}, ${feet} pye`,
  squeezed: 'Pa gen pasaj pyeton ki trase isit la, kidonk wout sa a pase ant machin ki pake. Fè atansyon.',

  sayPick: (place) => `Direksyon pou ${place}. Ki kote w ap soti?`,
  sayTap: 'Touche kote ou ye a sou kat la, oswa chwazi Anile pou w chwazi nan yon lis.',
  sayNoWay: (place, from) => `Nou pa jwenn okenn wout pou ${place} apati ${from}.`,
  sayRoute: (place, feet, minutes, steps) =>
    `Direksyon pou ${place}: ${feet} pye, anviwon ${minutes} minit, ${steps} etap.`,
  saySideView: (n) => `Vi sou kote ${n} etaj. Chwazi yon etaj pou w louvri l.`,
  sayList: (floor) => `Lis plas ak kote: ${floor}.`,

  publicFailed: 'Nou pa t ka chaje kat sa a. Verifye koneksyon ou epi eseye ankò.',
  publicNone: 'Pa gen okenn kat piblik sou lyen sa a. Petèt yo retire l, oswa lyen an chanje.',

  homeLabel: 'Paj akèy Bergeron Maps',
  finishTitle: 'Fini konekte',
  finishText: 'Konekte nan Bergeron Maps sou aparèy sa a.',
  signedInTitle: 'Ou konekte',
  signedInElsewhere: 'Bergeron Maps louvri nan onglè kote ou te mande imèl la. Ou ka fèmen onglè sa a.',
  continueHere: 'Kontinye nan onglè sa a',
  signingIn: 'Ap konekte…',
  checkEmail: 'Gade imèl ou',
  // The address goes right after "voye nan": "pou konekte nan <email>" read as signing in to the email.
  sentTo: ['Nou voye nan ', ' yon lyen ak yon kòd pou konekte.'],
  code: 'Kòd',
  signIn: 'Konekte',
  differentEmail: 'Sèvi ak yon lòt imèl',
  notInInbox: 'Li pa nan bwat resepsyon ou? Gade nan dosye espam lan. Lyen an ak kòd la ekspire nan inèdtan.',
  signInToSite: 'Konekte pou louvri sit ou',
  noPassword: 'N ap voye yon lyen pou konekte nan imèl ou. Ou pa bezwen modpas.',
  workEmail: 'Imèl travay',
  sending: 'Ap voye…',
  emailMeLink: 'Voye yon lyen pou konekte nan imèl mwen',
  tryWithoutAccount: 'Eseye san kont',
  enterEmail: 'Tape imèl travay ou.',
  enterCode: 'Tape kòd ki nan imèl la. Li gen 6 chif.',
  emailExample: 'non@konpayi.com',
  signInProblem: (p) => {
    switch (p.kind) {
      case 'link':
        return 'Lyen pou konekte sa a pa t mache. Petèt li ekspire oswa yo deja sèvi avè l (kèk sistèm imèl travay louvri lyen yo pou verifye yo). Tape imèl ou pou w resevwa yon nouvo lyen, oswa tape kòd ki nan imèl la.';
      case 'badCode':
        return 'Kòd sa a pa t mache. Konpare l ak imèl ki pi resan an (chak nouvo imèl ranplase kòd anvan an), oswa mande yon nouvo.';
      case 'unavailable':
        return 'Ou pa ka konekte isit la.';
      case 'tooMany':
        return 'Yo voye twòp imèl pou konekte. Tann yon minit epi eseye ankò.';
      case 'wait':
        return `Yo fèk voye yon imèl pou konekte. Tann ${p.seconds} segonn anvan ou mande yon lòt.`;
      case 'sendFailed':
        return `Nou pa ka voye imèl pou konekte a kounye a. Eseye ankò nan kèk minit, oswa ekri ${SUPPORT_EMAIL} si pwoblèm nan kontinye.`;
      case 'noAccount':
        return 'Imèl sa a poko gen kont. Mande manadjè ou oswa administratè a pou l ajoute l.';
      case 'offline':
        return 'Nou pa ka jwenn sèvè a. Verifye koneksyon ou epi eseye ankò.';
      case 'other':
        return 'Gen yon bagay ki pa mache. Verifye koneksyon ou epi eseye ankò.';
      case 'enterEmail':
        return ht.enterEmail;
      case 'enterCode':
        return ht.enterCode;
    }
  },

  // End User License Agreement and maintenance notice
  eulaTitle: 'Anvan ou kòmanse',
  eulaIntro:
    'Tanpri li Akò Lisans Itilizatè Final la. Li esplike kijan ou ka itilize Bergeron Maps ak kat ki ladan l yo. Chwazi Mwen dakò pou kontinye.',
  eulaChanged:
    'Akò Lisans Itilizatè Final la chanje. Tanpri li nouvo vèsyon an. Chwazi Mwen dakò pou kontinye itilize Bergeron Maps.',
  eulaRead: 'Li akò a',
  eulaEnglishOnly: 'Akò a an angle.',
  eulaAgree: 'Mwen dakò',
  signOut: 'Dekonekte',
  eulaFailed: 'Nou pa t ka anrejistre repons ou. Tcheke koneksyon ou epi eseye ankò.',
  easternTime: 'lè Lès',
  maintenanceSoon: (day: string, from: string, to: string) =>
    `Antretyen pwograme: ${day}, soti ${from} rive ${to}. Bergeron Maps ka pa disponib nan moman sa a.`,
  maintenanceNow: (to: string) => `Gen antretyen k ap fèt jiska ${to}. Kèk bagay ka pa mache pou yon ti tan.`,
  hideNotice: 'Kache avi sa a',
};
