import type { Messages } from './en';
import { SYMBOLS } from './symbols/pt';
import { joinWith } from '../model/words';
import { SUPPORT_EMAIL } from '../support';

/**
 * Brazilian Portuguese, the Portuguese most speakers in Florida grew up with.
 * Always "você", in the polite command form ("Toque", "Use"). Machine-drafted: a
 * native speaker should review it before it's promised to customers (see
 * docs/LANGUAGES.md).
 *
 * Portuguese joins "em", "de" and "a" with the article of the next word ("no",
 * "do", "ao"), and a name from the map has no known gender. So names from the
 * map come after "até", after a colon, or alone, never after a word that
 * would need the article.
 */

const span = (a: string, b: string) => (a === b ? a : `${a} a ${b}`);
const feet = (n: number) => `${n} ${n === 1 ? 'pé' : 'pés'}`;

export const pt: Messages = {
  words: {
    space: (label) => `Vaga ${label}`,
    spaceAlso: ['lugar', 'espaço'],
    searchSkip: ['o', 'a', 'os', 'as', 'um', 'uma', 'do', 'da'],
    noNumber: '(sem número)',
    spot: 'o ponto que você escolheu',
    symbol: (key) => SYMBOLS[key],
    place: 'Local',
    accessible: 'Acessível',
    accessibleAlso: ['deficiente', 'deficientes', 'PcD', 'PNE', 'cadeirante', 'cadeira de rodas'],
    goesTo: (floors) => `Vai para: ${floors}`,
    walkTo: (place) => `Caminhe até ${place}`,
    goInside: (b) => `Entre: ${b}`,
    leave: (b) => `Saia: ${b}`,
    take: (name) => `Use: ${name}`,
    takeTo: (name, way, floor) =>
      way === 'up'
        ? `Use ${name} para subir até ${floor}`
        : way === 'down'
          ? `Use ${name} para descer até ${floor}`
          : `Use ${name} para ir até ${floor}`,
    wayTo: (way, floor) =>
      way === 'up' ? `Suba até ${floor}` : way === 'down' ? `Desça até ${floor}` : `Siga até ${floor}`,
    places: 'Locais',
    row: (a, b) => `Fileira: vagas ${span(a, b)}`,
    parts: joinWith(', '),
    list: joinWith(', '),
    otherSpaces: (a, b) => `Outras vagas: ${span(a, b)}`,
  },
  language: 'Idioma',

  loading: 'Carregando…',
  loadingMap: 'Carregando o mapa…',
  tryAgain: 'Tentar novamente',
  allMaps: 'Todos os mapas',
  mapGone: 'Este mapa não está disponível. Talvez tenha sido excluído.',
  notPublished: 'Este mapa ainda não foi publicado, ou foi removido. Peça ao seu gerente para publicá-lo.',
  loadFailed: 'Não foi possível carregar a versão mais recente deste mapa. Verifique sua conexão e tente novamente.',
  mapUpdated: 'O mapa foi atualizado para a versão publicada mais recente.',

  previewBanner: 'Pré-visualização: é isto que os funcionários veem.',
  backToEditing: 'Voltar à edição',
  backToEditor: 'Voltar ao editor',
  draftWhen: (floor, when) => `${floor}, rascunho: ${when}`,
  updatedWhen: (floor, when) => `${floor}, atualizado em ${when}`,
  listButton: 'Lista de vagas e locais',
  listButtonTitle: 'Lista de vagas e locais deste andar',
  refresh: 'Atualizar o mapa',
  refreshTitle: 'Obter a versão mais recente',

  mapOf: (floor) => `Mapa: ${floor}. Use a busca para encontrar uma vaga ou um local.`,
  showWholeFloor: 'Ver o andar inteiro',
  notesButton: 'Suas notas',
  notesTitle: 'Notas',
  notesPlaceholder: 'Por exemplo, o VIN de um carro que você precisa tirar',
  notesPrivate: 'Salvas somente neste aparelho.',
  notesLimit: (n: number) => `As notas podem ter até ${n} caracteres.`,
  notesErase: 'Apagar',
  notesEraseAsk: 'Tem certeza de que deseja apagar suas notas?',
  yes: 'Sim',
  no: 'Não',
  youAreHere: 'Você está aqui',
  floorShown: (floor) => `Mostrando: ${floor}.`,
  floorShownWithRoute: (floor) => `Mostrando: ${floor}, com o trajeto.`,

  searchPlaceholder: 'Buscar uma vaga, ex.: B16',
  searchLabel: 'Buscar uma vaga de estacionamento',
  searchResults: 'Resultados da busca',
  noMatchFor: (q) => `Nenhuma vaga ou local chamado “${q}” neste mapa. Confira o número e tente novamente.`,
  noMatches: 'Nenhum resultado',
  manyResults: (n) => `${n} resultados mostrados. Digite mais para filtrar.`,
  results: (n) => (n === 1 ? '1 resultado' : `${n} resultados`),

  close: 'Fechar',
  goInside: 'Entrar',
  directions: 'Como chegar',
  linkCopied: 'Link copiado',
  shareLinkTo: (name) => `Compartilhar um link: ${name}`,
  shareThis: 'Compartilhar um link deste local',
  accessibleSpace: 'Vaga acessível',
  object: 'Item',

  floors: 'Andares',
  outside: 'Área externa',
  backOutsideTo: (floor) => `Voltar para fora: ${floor}`,
  allFloors: 'Todos os andares',
  allFloorsLabel: 'Vista lateral de todos os andares',
  allFloorsTitle: 'Ver todos os andares empilhados, vistos de lado',

  listOf: (floor) => `Vagas e locais: ${floor}`,
  listCount: (n) => `${n} ${n === 1 ? 'item' : 'itens'}. Escolha um para vê-lo no mapa.`,
  listEmpty: 'Ainda não há nada com nome neste andar.',
  closeList: 'Fechar a lista',

  sideView: 'Vista lateral',
  sideViewOf: (building) => `${building}, vista lateral`,
  tapAFloor: 'Toque em um andar para abri-lo.',
  closeSideView: 'Fechar a vista lateral',
  ramp: 'Rampa',
  stairs: 'Escada',
  escalator: 'Escada rolante',
  elevator: 'Elevador',
  yourRoute: 'Seu trajeto',
  noConnections: 'Ainda não há rampas, escadas nem elevadores ligando estes andares no mapa.',
  shownNow: 'na tela agora',
  spaceCount: (n) => (n === 1 ? '1 vaga' : `${n} vagas`),
  open: (floor) => `Abrir: ${floor}`,

  directionsTo: (place) => `Como chegar: ${place}`,
  whereFrom: 'De onde você está saindo?',
  tapOnMap: 'Toque no mapa onde você está',
  tapNow: 'Toque onde você está agora',
  whichFloor: 'Em que andar você está?',
  tapOnFloor: (floor: string) => `Toque onde você está em ${floor}`,
  cancel: 'Cancelar',
  to: (place) => `Destino: ${place}`,
  finding: 'Procurando o caminho…',
  alreadyThere: 'Você já está aqui.',
  noWay: (from, noStairs) =>
    `Não encontramos um caminho${noStairs ? ' sem escadas' : ''} a partir de ${from}. Talvez falte no mapa uma porta, uma passagem de pedestres ou uma ligação entre andares. Peça ao seu gerente para verificar.`,
  changeStart: 'Mudar o ponto de partida',
  allowStairs: 'Permitir escadas',
  avoidStairs: 'Evitar escadas',
  closeDirections: 'Fechar o trajeto',
  // Feet stay feet: the map measures in feet.
  routeSummary: (n, minutes, from) => `${feet(n)}, cerca de ${minutes} min a partir de ${from}`,
  walkLength: (floor, n) => `${floor}, ${feet(n)}`,
  squeezed:
    'Não há passagem de pedestres desenhada aqui, então este caminho passa entre carros estacionados. Tome cuidado.',

  sayPick: (place) => `Como chegar: ${place}. De onde você está saindo?`,
  sayTap: 'Toque no mapa onde você está, ou escolha Cancelar para escolher em uma lista.',
  sayNoWay: (place, from) => `Nenhum caminho encontrado até ${place} a partir de ${from}.`,
  sayRoute: (place, n, minutes, steps) =>
    `Como chegar: ${place}. ${feet(n)}, cerca de ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}, ${steps} ${steps === 1 ? 'etapa' : 'etapas'}.`,
  saySideView: (n) => `Vista lateral de ${n} ${n === 1 ? 'andar' : 'andares'}. Escolha um andar para abri-lo.`,
  sayList: (floor) => `Lista de vagas e locais: ${floor}.`,

  publicFailed: 'Não foi possível carregar este mapa. Verifique sua conexão e tente novamente.',
  publicNone: 'Não há nenhum mapa público neste link. Talvez tenha sido retirado do ar, ou o link mudou.',

  homeLabel: 'Página inicial da Bergeron Maps',
  finishTitle: 'Concluir o login',
  finishText: 'Faça login na Bergeron Maps neste aparelho.',
  signedInTitle: 'Login concluído',
  signedInElsewhere: 'A Bergeron Maps está aberta na aba em que você pediu o e-mail. Você pode fechar esta aba.',
  continueHere: 'Continuar nesta aba',
  signingIn: 'Fazendo login…',
  checkEmail: 'Confira seu e-mail',
  sentTo: ['Enviamos um link e um código de login para ', '.'],
  code: 'Código',
  signIn: 'Fazer login',
  differentEmail: 'Usar outro e-mail',
  notInInbox: 'Não está na caixa de entrada? Confira a pasta de spam. O link e o código expiram em uma hora.',
  signInToSite: 'Faça login para abrir seu site',
  noPassword: 'Vamos enviar um link de login para o seu e-mail. Não é preciso senha.',
  workEmail: 'E-mail do trabalho',
  sending: 'Enviando…',
  emailMeLink: 'Receber um link de login por e-mail',
  tryWithoutAccount: 'Experimentar sem conta',
  enterEmail: 'Digite seu e-mail do trabalho.',
  enterCode: 'Digite o código do e-mail. Ele tem 6 dígitos.',
  emailExample: 'nome@empresa.com',
  signInProblem: (p) => {
    switch (p.kind) {
      case 'link':
        return 'Esse link de login não funcionou. Talvez tenha expirado ou já tenha sido usado (alguns sistemas de e-mail de empresas abrem os links para verificá-los). Digite seu e-mail para receber um novo link, ou digite o código do e-mail.';
      case 'badCode':
        return 'Esse código não funcionou. Compare com o e-mail mais recente (cada novo e-mail substitui o código anterior), ou peça um novo.';
      case 'unavailable':
        return 'Não é possível fazer login aqui.';
      case 'tooMany':
        return 'Muitos e-mails de login foram enviados. Espere um minuto e tente novamente.';
      case 'wait':
        return `Um e-mail de login acabou de ser enviado. Espere ${p.seconds} ${p.seconds === 1 ? 'segundo' : 'segundos'} antes de pedir outro.`;
      case 'sendFailed':
        return `Não foi possível enviar o e-mail de login agora. Tente novamente em alguns minutos ou, se o problema continuar, escreva para ${SUPPORT_EMAIL}.`;
      case 'noAccount':
        return 'Este e-mail ainda não tem uma conta. Peça ao seu gerente ou administrador para adicioná-lo.';
      case 'offline':
        return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
      case 'other':
        return 'Algo deu errado. Verifique sua conexão e tente novamente.';
      case 'enterEmail':
        return pt.enterEmail;
      case 'enterCode':
        return pt.enterCode;
    }
  },

  // End User License Agreement and maintenance notice
  eulaTitle: 'Antes de começar',
  eulaIntro:
    'Leia o Contrato de Licença de Usuário Final. Ele explica como você pode usar o Bergeron Maps e os mapas nele. Escolha Concordo para continuar.',
  eulaChanged:
    'O Contrato de Licença de Usuário Final mudou. Leia a nova versão. Escolha Concordo para continuar usando o Bergeron Maps.',
  eulaRead: 'Ler o contrato',
  eulaEnglishOnly: 'O contrato está em inglês.',
  eulaAgree: 'Concordo',
  signOut: 'Sair',
  eulaFailed: 'Não foi possível salvar sua resposta. Verifique sua conexão e tente novamente.',
  easternTime: 'horário do Leste',
  maintenanceSoon: (day: string, from: string, to: string) =>
    `Manutenção programada: ${day}, de ${from} até ${to}. O Bergeron Maps pode ficar indisponível nesse horário.`,
  maintenanceNow: (to: string) =>
    `Manutenção em andamento até ${to}. Algumas funções podem não funcionar por um curto período.`,
  hideNotice: 'Ocultar este aviso',
};
