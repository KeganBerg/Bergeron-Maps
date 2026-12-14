import type { CustomerWords } from './types';

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const pt: CustomerWords = {
  hello: (first) => (first ? `Olá, ${first},` : 'Olá,'),
  team: 'Equipe Bergeron Maps',
  welcomeAboard: 'Boas-vindas,',
  thanks: 'Obrigado,',
  helpHeading: 'Estamos aqui para ajudar',
  helpBody: (phone, email) => `Ligue para ${phone}, escreva para ${email} ou responda a este e-mail.`,
  helpNoReply: (phone, email) => `Ligue para ${phone} ou escreva para ${email}.`,
  days: (n) => `${n} ${s(n, 'dia', 'dias')}`,
  locations: (n) => `${n} ${s(n, 'local', 'locais')}`,
  perMonth: (amount) => `${amount} por mês`,

  order: {
    heading: 'Seu pedido',
    company: 'Empresa',
    locations: 'Locais',
    newLocations: 'Novos locais',
    contract: 'Contrato',
    contractValue: (m) => `${m} meses, pago mensalmente`,
    monthlyFee: 'Mensalidade',
    monthlyStarts: 'Começa 30 dias após o seu pagamento',
  },
  signInLink: {
    once: 'Este botão faz o seu login uma única vez, dentro de uma hora. Depois disso, faça login com este e-mail e enviaremos um novo link. Não há senha para lembrar.',
    withEmail: (email) =>
      `Faça login com este e-mail (${email}) e enviaremos um link de login. Não há senha para lembrar.`,
    onceShort: 'Este botão faz o seu login uma única vez, dentro de uma hora. Depois disso, faça login como sempre.',
    usual: 'Faça login com o e-mail que você usa no Bergeron Maps.',
  },

  welcome: {
    subject: 'Boas-vindas ao Bergeron Maps',
    preview: 'Sua conta está aberta. Estes são seus primeiros passos.',
    heading: 'Boas-vindas ao Bergeron Maps',
    intro: (company) => `Obrigado por escolher o Bergeron Maps. A conta de ${company} está aberta e pronta para você.`,
    button: 'Fazer login e começar',
    stepsHeading: 'Seus primeiros passos',
    steps: (n) => [
      [
        `Dê nome à sua empresa e ${s(n, 'ao seu local', 'aos seus locais')}`,
        'Adicione o nome e o endereço de cada site.',
      ],
      [
        'Crie seu primeiro mapa',
        'Responda a quatro perguntas e nós montamos as fileiras, ou comece com uma foto do seu desenho feito à mão.',
      ],
      ['Publique', 'Suas alterações ficam como rascunho até você publicar.'],
      ['Imprima placas QR', 'Imprima uma para cada andar. Os visitantes escaneiam para abrir o seu mapa.'],
      ['Dê acesso à sua equipe', 'Compartilhe o código do site ou adicione gerentes por e-mail.'],
    ],
    checklist:
      'Uma lista na sua página inicial guia você em cada passo. Há vídeos curtos em Treinamento, na barra lateral.',
  },
  moreLocations: {
    subject: (n) =>
      n === 1 ? 'Seu novo local no Bergeron Maps está pronto' : `Seus ${n} novos locais no Bergeron Maps estão prontos`,
    preview: (n) => `Obrigado pelo seu pedido. Veja como ${s(n, 'adicioná-lo', 'adicioná-los')}.`,
    heading: (n) => (n === 1 ? 'Seu novo local está pronto' : `Seus ${n} novos locais estão prontos`),
    intro: (company, n) =>
      `Obrigado por crescer com o Bergeron Maps. ${company} agora tem espaço para mais ${n} ${s(n, 'local', 'locais')}.`,
    button: (n) => s(n, 'Adicionar seu novo local', 'Adicionar seus novos locais'),
    stepsHeading: (n) => s(n, 'Como adicioná-lo', 'Como adicioná-los'),
    steps: (n) => [
      ['Abra Sites e pessoas', 'Fica na barra lateral.'],
      ['Clique em Adicionar site', `Dê ${s(n, 'a ele', 'a cada um')} um nome e um endereço.`],
      ['Crie o mapa e publique', 'Depois imprima placas QR para cada andar.'],
    ],
  },
  overdue: {
    subject: (days) => `Pagamento atrasado: faltam ${days} para o seu serviço Bergeron Maps parar`,
    preview: (days) => `Pague em até ${days} para seus mapas continuarem funcionando.`,
    heading: (days) => `Pagamento atrasado: faltam ${days}`,
    couldNot: (amount, company) =>
      `Não conseguimos cobrar a mensalidade de ${amount} do serviço Bergeron Maps de ${company}.`,
    willStop: (days) => `Se não for paga em até ${days}, seu serviço vai parar.`,
    whatStops:
      'Sua equipe não poderá abrir seus mapas e seus links públicos não vão funcionar até o pagamento ser feito. Nada é apagado.',
    amountDue: 'Valor devido',
    payBy: 'Pague até',
    pay: 'Pagar agora',
    note: 'Nessa página você pode pagar com outro cartão. Já pagou? Obrigado, pode ignorar este e-mail.',
  },
  paused: {
    subject: 'Seu serviço Bergeron Maps está pausado',
    preview: 'Seus mapas ficam desligados até o pagamento ser feito. Nada foi apagado.',
    heading: 'Seu serviço Bergeron Maps está pausado',
    body: 'Não conseguimos cobrar o seu pagamento, então seu serviço está pausado: sua equipe não pode abrir seus mapas e seus links públicos não funcionam. Nada foi apagado.',
    back: 'Tudo volta assim que o pagamento for feito.',
    amountDue: 'Valor devido',
    pay: 'Pagar agora',
    open: 'Abrir o Bergeron Maps',
    mistake: 'Acha que é um erro? Responda a este e-mail.',
  },
  term: {
    tell: (email) => `Responda a este e-mail ou escreva para ${email}.`,
    headsUp: {
      subject: (f) => `Seu prazo do Bergeron Maps termina em ${f.ends}`,
      heading: (f) => `Seu prazo termina em ${f.daysLeft} dias`,
      lines: (f) => [
        `O prazo de ${f.months} meses de ${f.company} (${f.where}) termina em <strong>${f.ends}</strong>.`,
        `Ele é renovado automaticamente por mais ${f.months} meses pelo mesmo preço, ${f.price}. Você não precisa fazer nada.`,
        `Se não quiser renovar, avise-nos até <strong>${f.noticeBy}</strong>. ${f.tell}`,
      ],
    },
    lastCall: {
      subject: (f) => `Último lembrete: seu prazo do Bergeron Maps é renovado em ${f.ends}`,
      heading: (f) => `Seu prazo é renovado em ${f.daysLeft} dias`,
      lines: (f) => [
        `O prazo de ${f.months} meses de ${f.company} (${f.where}) termina em <strong>${f.ends}</strong>. Um novo prazo de ${f.months} meses começa automaticamente, por ${f.price}.`,
        `Se não quiser renovar, avise-nos até <strong>${f.noticeBy}</strong>, daqui a ${f.daysToNotice} ${s(f.daysToNotice, 'dia', 'dias')}. ${f.tell}`,
        'Se quiser manter seus mapas, não precisa fazer nada.',
      ],
    },
    renewed: {
      subject: () => 'Seu prazo do Bergeron Maps foi renovado',
      heading: () => 'Seu prazo foi renovado',
      lines: (f) => [
        `Um novo prazo de ${f.months} meses para ${f.company} (${f.where}) começou em ${f.begins}. Ele termina em <strong>${f.ends}</strong>.`,
        `O preço continua ${f.price}. Cada fatura mensal mostra quantos meses do prazo faltam.`,
        'Obrigado por continuar com a gente.',
      ],
    },
  },
  unfinished: {
    subject: 'Seu pedido do Bergeron Maps não foi concluído',
    preview: 'Nada foi cobrado. Suas escolhas estão salvas.',
    heading: 'Seu pedido não foi concluído',
    started: (company) =>
      `Você começou um pedido${company ? ` para ${company}` : ''} em bergeronmaps.com, mas não terminou o pagamento, então nada foi cobrado.`,
    ifStill: 'Se ainda quiser seu mapa, o botão abaixo abre o pedido com suas escolhas já preenchidas.',
    button: 'Concluir seu pedido',
    onlyOnce: 'Este é o único lembrete que enviaremos sobre este pedido.',
  },
  quote: {
    subject: 'Seu orçamento do Bergeron Maps',
    preview: 'Aqui está o orçamento que você pediu, com um link para fazer o pedido.',
    heading: 'Seu orçamento do Bergeron Maps',
    intro: 'Aqui está o orçamento que você pediu em bergeronmaps.com.',
    setup: (n, each) => (n === 1 ? 'Configuração, 1 local' : `Configuração, ${n} locais a ${each} cada`),
    oneTime: (total) => `${total} uma única vez`,
    monthly: 'Serviço mensal',
    monthlyValue: (perMonth) => `${perMonth}, a partir de 30 dias após o pagamento da configuração`,
    term: 'Prazo',
    termValue: (m) => `${m} meses`,
    assisted: 'Configuração assistida',
    assistedValue: 'Incluída: ajudamos a criar seus primeiros mapas',
    due: 'A pagar ao fazer o pedido',
    button: 'Abrir este pedido',
    note: 'O botão abre o pedido com estas escolhas, pronto para pagar.',
  },
};
