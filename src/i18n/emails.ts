import type { LanguageCode } from './languages';

/**
 * The emails a person gets in their own language: the sign-in email (Supabase's Magic Link and
 * Confirm signup templates, built from these words by src/i18n/emailTemplates.ts) and the "you
 * now have access" email the site's Worker sends after Give access (worker/index.js). The billing
 * emails' words, and the help section and sign-off every customer email ends with, are in
 * customerEmails/.
 *
 * Kept apart from the app's words (en.ts and the rest) so the Worker can import them without the
 * map symbols. Machine-drafted like the rest: native speakers review them on the same sheets
 * (docs/LANGUAGES.md). French writes the no-break space before : ? ! as \u00a0. Names from the
 * map come after a colon in French and Portuguese, where "à" and "de" would need the article.
 */

/** What the new person may do, as the access email says it. */
export type AccessKind = 'view' | 'manageAll' | 'manage';

export interface EmailWords {
  signIn: {
    /** Subject line, page title and heading. */
    subject: string;
    /** The grey line inboxes show next to the subject. */
    preview: string;
    /** Magic Link: someone who has signed in before. */
    body: string;
    /** Confirm signup: the first sign-in for an email. */
    welcome: string;
    button: string;
    orCode: string;
    ignore: string;
    ignoreNew: string;
  };
  /** "Questions? Email " and what follows the support address. */
  questions: readonly [string, string];
  access: {
    subject: (where: string) => string;
    heading: string;
    /** `where` may already be HTML (<strong>), so it is never changed here. */
    canNow: (kind: AccessKind, where: string) => string;
    open: string;
    signInWith: (email: string) => string;
  };
  /** The scheduled maintenance notice (worker/maintenance.js), in Eastern Time as the SLA states it. */
  maintenance: {
    subject: (day: string) => string;
    heading: string;
    when: (day: string, from: string, to: string) => string;
    during: string;
    /** The language's words for Eastern Time, after the end time. */
    zone: string;
  };
  /** Between site names in a list. */
  comma: string;
}

const en: EmailWords = {
  signIn: {
    subject: 'Sign in to Bergeron Maps',
    preview: 'Your sign-in link and code for Bergeron Maps. They work once and expire in an hour.',
    body: 'Press the button to sign in. There’s no password. The link works once and expires in an hour.',
    welcome:
      'Welcome. Press the button to finish setting up your sign-in. There’s no password. The link works once and expires in an hour.',
    button: 'Sign in',
    orCode: 'Or type this code on the sign-in page:',
    ignore: 'If you didn’t ask to sign in, you can ignore this email. No one can sign in without the link or code.',
    ignoreNew:
      'If you didn’t ask for this, you can ignore this email. Nothing happens unless the link or code is used.',
  },
  questions: ['Questions? Email ', ''],
  access: {
    subject: (where) => `You now have access to ${where} on Bergeron Maps`,
    heading: 'You’ve been given access',
    canNow: (kind, where) =>
      kind === 'view'
        ? `You can now view the maps for ${where} on Bergeron Maps.`
        : kind === 'manageAll'
          ? `You can now manage every site in ${where} on Bergeron Maps.`
          : `You can now manage ${where} on Bergeron Maps.`,
    open: 'Open Bergeron Maps',
    signInWith: (email) =>
      `Sign in with ${email}. We’ll email you a sign-in link and code, so there’s no password to set.`,
  },
  maintenance: {
    subject: (day) => `Scheduled maintenance on ${day}`,
    heading: 'Scheduled maintenance',
    when: (day, from, to) => `Bergeron Maps will have scheduled maintenance on ${day}, from ${from} to ${to}.`,
    during: 'During this time, the app and your maps may not open. Nothing is lost, and you don’t need to do anything.',
    zone: 'Eastern Time',
  },
  comma: ', ',
};

const es: EmailWords = {
  signIn: {
    subject: 'Inicie sesión en Bergeron Maps',
    preview: 'Su enlace y su código para iniciar sesión en Bergeron Maps. Funcionan una sola vez y vencen en una hora.',
    body: 'Pulse el botón para iniciar sesión. No hay contraseña. El enlace funciona una sola vez y vence en una hora.',
    welcome:
      'Le damos la bienvenida. Pulse el botón para terminar de configurar su inicio de sesión. No hay contraseña. El enlace funciona una sola vez y vence en una hora.',
    button: 'Iniciar sesión',
    orCode: 'O escriba este código en la página de inicio de sesión:',
    ignore:
      'Si no pidió iniciar sesión, puede ignorar este correo. Nadie puede iniciar sesión sin el enlace o el código.',
    ignoreNew: 'Si no pidió esto, puede ignorar este correo. No pasa nada si no se usa el enlace o el código.',
  },
  questions: ['¿Preguntas? Escriba a ', ''],
  access: {
    subject: (where) => `Ya tiene acceso a ${where} en Bergeron Maps`,
    heading: 'Ya tiene acceso',
    canNow: (kind, where) =>
      kind === 'view'
        ? `Ahora puede ver los mapas de ${where} en Bergeron Maps.`
        : kind === 'manageAll'
          ? `Ahora puede administrar todos los sitios de ${where} en Bergeron Maps.`
          : `Ahora puede administrar ${where} en Bergeron Maps.`,
    open: 'Abrir Bergeron Maps',
    signInWith: (email) =>
      `Inicie sesión con ${email}. Le enviaremos por correo un enlace y un código para iniciar sesión, así que no tiene que crear una contraseña.`,
  },
  maintenance: {
    subject: (day) => `Mantenimiento programado el ${day}`,
    heading: 'Mantenimiento programado',
    when: (day, from, to) => `Bergeron Maps tendrá mantenimiento programado el ${day}, de ${from} a ${to}.`,
    during:
      'Durante ese tiempo, es posible que la aplicación y sus mapas no abran. No se pierde nada y no tiene que hacer nada.',
    zone: 'hora del Este',
  },
  comma: ', ',
};

const zh: EmailWords = {
  signIn: {
    subject: '登录 Bergeron Maps',
    preview: '您的 Bergeron Maps 登录链接和验证码。仅可使用一次，一小时后失效。',
    body: '请点击按钮登录。无需密码。此链接仅可使用一次，一小时后失效。',
    welcome: '欢迎。请点击按钮完成登录设置。无需密码。此链接仅可使用一次，一小时后失效。',
    button: '登录',
    orCode: '或在登录页面输入此验证码：',
    ignore: '如果您没有申请登录，可以忽略此邮件。没有此链接或验证码，任何人都无法登录。',
    ignoreNew: '如果这不是您申请的，可以忽略此邮件。只要不使用链接或验证码，就不会有任何变化。',
  },
  questions: ['有问题？请发邮件至 ', '。'],
  access: {
    subject: (where) => `您已获得 ${where} 的 Bergeron Maps 访问权限`,
    heading: '您已获得访问权限',
    canNow: (kind, where) =>
      kind === 'view'
        ? `您现在可以在 Bergeron Maps 上查看 ${where} 的地图。`
        : kind === 'manageAll'
          ? `您现在可以在 Bergeron Maps 上管理 ${where} 的所有场地。`
          : `您现在可以在 Bergeron Maps 上管理 ${where}。`,
    open: '打开 Bergeron Maps',
    signInWith: (email) => `请使用 ${email} 登录。我们会通过邮件向您发送登录链接和验证码，无需设置密码。`,
  },
  maintenance: {
    subject: (day) => `计划维护：${day}`,
    heading: '计划维护',
    when: (day, from, to) => `Bergeron Maps 将于 ${day} ${from} 至 ${to} 进行计划维护。`,
    during: '在此期间，应用和您的地图可能无法打开。不会丢失任何内容，您无需进行任何操作。',
    zone: '美国东部时间',
  },
  comma: '、',
};

const zhHant: EmailWords = {
  signIn: {
    subject: '登入 Bergeron Maps',
    preview: '您的 Bergeron Maps 登入連結和驗證碼。僅能使用一次，一小時後失效。',
    body: '請按下按鈕登入。不需要密碼。此連結僅能使用一次，一小時後失效。',
    welcome: '歡迎。請按下按鈕完成登入設定。不需要密碼。此連結僅能使用一次，一小時後失效。',
    button: '登入',
    orCode: '或在登入頁面輸入此驗證碼：',
    ignore: '如果您沒有要求登入，可以忽略這封郵件。沒有此連結或驗證碼，任何人都無法登入。',
    ignoreNew: '如果這不是您要求的，可以忽略這封郵件。只要不使用連結或驗證碼，就不會有任何變化。',
  },
  questions: ['有問題嗎？請寄電子郵件至 ', '。'],
  access: {
    subject: (where) => `您已取得 ${where} 的 Bergeron Maps 存取權限`,
    heading: '您已取得存取權限',
    canNow: (kind, where) =>
      kind === 'view'
        ? `您現在可以在 Bergeron Maps 上檢視 ${where} 的地圖。`
        : kind === 'manageAll'
          ? `您現在可以在 Bergeron Maps 上管理 ${where} 的所有場地。`
          : `您現在可以在 Bergeron Maps 上管理 ${where}。`,
    open: '開啟 Bergeron Maps',
    signInWith: (email) => `請使用 ${email} 登入。我們會用電子郵件寄給您登入連結和驗證碼，不需要設定密碼。`,
  },
  maintenance: {
    subject: (day) => `預定維護：${day}`,
    heading: '預定維護',
    when: (day, from, to) => `Bergeron Maps 將於 ${day} ${from} 至 ${to} 進行預定維護。`,
    during: '在此期間，應用程式和您的地圖可能無法開啟。不會遺失任何內容，您不需要做任何事。',
    zone: '美國東部時間',
  },
  comma: '、',
};

const tl: EmailWords = {
  signIn: {
    subject: 'Mag-sign in sa Bergeron Maps',
    preview:
      'Ang iyong link at code para mag-sign in sa Bergeron Maps. Isang beses lang gagana ang mga ito at mag-e-expire sa loob ng isang oras.',
    body: 'Pindutin ang button para mag-sign in. Walang password. Isang beses lang gagana ang link at mag-e-expire ito sa loob ng isang oras.',
    welcome:
      'Maligayang pagdating. Pindutin ang button para tapusin ang pag-set up ng iyong pag-sign in. Walang password. Isang beses lang gagana ang link at mag-e-expire ito sa loob ng isang oras.',
    button: 'Mag-sign in',
    orCode: 'O i-type ang code na ito sa page para mag-sign in:',
    ignore:
      'Kung hindi ikaw ang humiling na mag-sign in, puwede mong balewalain ang email na ito. Walang makakapag-sign in nang wala ang link o code.',
    ignoreNew:
      'Kung hindi ikaw ang humiling nito, puwede mong balewalain ang email na ito. Walang mangyayari hangga’t hindi ginagamit ang link o code.',
  },
  questions: ['May tanong? Mag-email sa ', ''],
  access: {
    subject: (where) => `May access ka na sa ${where} sa Bergeron Maps`,
    heading: 'Binigyan ka ng access',
    canNow: (kind, where) =>
      kind === 'view'
        ? `Puwede mo nang tingnan ang mga mapa ng ${where} sa Bergeron Maps.`
        : kind === 'manageAll'
          ? `Puwede mo nang pamahalaan ang lahat ng site ng ${where} sa Bergeron Maps.`
          : `Puwede mo nang pamahalaan ang ${where} sa Bergeron Maps.`,
    open: 'Buksan ang Bergeron Maps',
    signInWith: (email) =>
      `Mag-sign in gamit ang ${email}. Padadalhan ka namin ng link at code sa email para mag-sign in, kaya hindi mo kailangang gumawa ng password.`,
  },
  maintenance: {
    subject: (day) => `Nakatakdang maintenance sa ${day}`,
    heading: 'Nakatakdang maintenance',
    when: (day, from, to) =>
      `Magkakaroon ng nakatakdang maintenance ang Bergeron Maps sa ${day}, mula ${from} hanggang ${to}.`,
    during:
      'Sa oras na iyon, maaaring hindi bumukas ang app at ang inyong mga mapa. Walang mawawala, at wala kayong kailangang gawin.',
    zone: 'oras sa Eastern Time',
  },
  comma: ', ',
};

const vi: EmailWords = {
  signIn: {
    subject: 'Đăng nhập Bergeron Maps',
    preview: 'Liên kết và mã đăng nhập Bergeron Maps của bạn. Chỉ dùng được một lần và hết hạn sau một giờ.',
    body: 'Hãy bấm nút để đăng nhập. Không cần mật khẩu. Liên kết chỉ dùng được một lần và hết hạn sau một giờ.',
    welcome:
      'Chào mừng bạn. Hãy bấm nút để hoàn tất việc thiết lập đăng nhập. Không cần mật khẩu. Liên kết chỉ dùng được một lần và hết hạn sau một giờ.',
    button: 'Đăng nhập',
    orCode: 'Hoặc nhập mã này trên trang đăng nhập:',
    ignore:
      'Nếu bạn không yêu cầu đăng nhập, bạn có thể bỏ qua email này. Không ai có thể đăng nhập nếu không có liên kết hoặc mã.',
    ignoreNew:
      'Nếu bạn không yêu cầu việc này, bạn có thể bỏ qua email này. Sẽ không có gì xảy ra nếu liên kết hoặc mã không được dùng.',
  },
  questions: ['Có câu hỏi? Hãy gửi email đến ', ''],
  access: {
    subject: (where) => `Bạn đã có quyền truy cập ${where} trên Bergeron Maps`,
    heading: 'Bạn đã được cấp quyền truy cập',
    canNow: (kind, where) =>
      kind === 'view'
        ? `Giờ đây bạn có thể xem bản đồ của ${where} trên Bergeron Maps.`
        : kind === 'manageAll'
          ? `Giờ đây bạn có thể quản lý mọi cơ sở của ${where} trên Bergeron Maps.`
          : `Giờ đây bạn có thể quản lý ${where} trên Bergeron Maps.`,
    open: 'Mở Bergeron Maps',
    signInWith: (email) =>
      `Hãy đăng nhập bằng ${email}. Chúng tôi sẽ gửi email cho bạn liên kết và mã đăng nhập, nên bạn không cần đặt mật khẩu.`,
  },
  maintenance: {
    subject: (day) => `Bảo trì theo lịch vào ${day}`,
    heading: 'Bảo trì theo lịch',
    when: (day, from, to) => `Bergeron Maps sẽ bảo trì theo lịch vào ${day}, từ ${from} đến ${to}.`,
    during:
      'Trong thời gian này, ứng dụng và bản đồ của bạn có thể không mở được. Không có gì bị mất và bạn không cần làm gì.',
    zone: 'giờ miền Đông',
  },
  comma: ', ',
};

const fr: EmailWords = {
  signIn: {
    subject: 'Connectez-vous à Bergeron Maps',
    preview:
      'Votre lien et votre code de connexion à Bergeron Maps. Ils ne fonctionnent qu’une fois et expirent dans une heure.',
    body: 'Appuyez sur le bouton pour vous connecter. Aucun mot de passe. Le lien ne fonctionne qu’une fois et expire dans une heure.',
    welcome:
      'Bienvenue. Appuyez sur le bouton pour terminer la configuration de votre connexion. Aucun mot de passe. Le lien ne fonctionne qu’une fois et expire dans une heure.',
    button: 'Se connecter',
    orCode: 'Ou tapez ce code sur la page de connexion\u00a0:',
    ignore:
      'Si vous n’avez pas demandé à vous connecter, vous pouvez ignorer ce courriel. Personne ne peut se connecter sans le lien ou le code.',
    ignoreNew:
      'Si vous n’avez rien demandé, vous pouvez ignorer ce courriel. Rien ne se passe tant que le lien ou le code n’est pas utilisé.',
  },
  questions: ['Des questions\u00a0? Écrivez à ', ''],
  access: {
    subject: (where) => `Nouvel accès dans Bergeron Maps\u00a0: ${where}`,
    heading: 'Vous avez maintenant accès',
    canNow: (kind, where) =>
      kind === 'view'
        ? `Vous pouvez maintenant consulter les cartes dans Bergeron Maps\u00a0: ${where}.`
        : kind === 'manageAll'
          ? `Vous pouvez maintenant gérer tous les sites de cette entreprise dans Bergeron Maps\u00a0: ${where}.`
          : `Vous pouvez maintenant gérer ${where} dans Bergeron Maps.`,
    open: 'Ouvrir Bergeron Maps',
    signInWith: (email) =>
      `Connectez-vous avec ${email}. Nous vous enverrons par courriel un lien et un code de connexion, sans mot de passe à créer.`,
  },
  maintenance: {
    subject: (day) => `Maintenance prévue le ${day}`,
    heading: 'Maintenance prévue',
    when: (day, from, to) => `Bergeron Maps fera une maintenance prévue le ${day}, de ${from} à ${to}.`,
    during:
      'Pendant ce temps, l’application et vos cartes pourraient ne pas s’ouvrir. Rien n’est perdu et vous n’avez rien à faire.',
    zone: 'heure de l’Est',
  },
  comma: ', ',
};

const ht: EmailWords = {
  signIn: {
    subject: 'Konekte nan Bergeron Maps',
    preview: 'Lyen ak kòd ou pou konekte nan Bergeron Maps. Yo mache yon sèl fwa epi yo ekspire nan inèdtan.',
    body: 'Peze bouton an pou w konekte. Pa gen modpas. Lyen an mache yon sèl fwa epi li ekspire nan inèdtan.',
    welcome:
      'Byenveni. Peze bouton an pou w fini prepare koneksyon ou. Pa gen modpas. Lyen an mache yon sèl fwa epi li ekspire nan inèdtan.',
    button: 'Konekte',
    orCode: 'Oswa tape kòd sa a nan paj pou konekte a:',
    ignore:
      'Si se pa ou ki te mande pou konekte, ou ka inyore imèl sa a. Pèsonn pa ka konekte san lyen an oswa kòd la.',
    ignoreNew:
      'Si se pa ou ki te mande sa, ou ka inyore imèl sa a. Anyen p ap rive toutotan pèsonn pa sèvi ak lyen an oswa kòd la.',
  },
  questions: ['Ou gen kesyon? Voye yon imèl bay ', ''],
  access: {
    subject: (where) => `Kounye a ou gen aksè nan ${where} sou Bergeron Maps`,
    heading: 'Yo ba ou aksè',
    canNow: (kind, where) =>
      kind === 'view'
        ? `Kounye a ou ka wè kat ${where} yo sou Bergeron Maps.`
        : kind === 'manageAll'
          ? `Kounye a ou ka jere tout sit ${where} yo sou Bergeron Maps.`
          : `Kounye a ou ka jere ${where} sou Bergeron Maps.`,
    open: 'Louvri Bergeron Maps',
    signInWith: (email) =>
      `Konekte ak ${email}. N ap voye yon lyen ak yon kòd pou konekte nan imèl ou, kidonk ou pa bezwen kreye modpas.`,
  },
  maintenance: {
    subject: (day) => `Antretyen pwograme ${day}`,
    heading: 'Antretyen pwograme',
    when: (day, from, to) => `Bergeron Maps ap fè yon antretyen pwograme ${day}, soti ${from} rive ${to}.`,
    during: 'Pandan tan sa a, aplikasyon an ak kat ou yo ka pa louvri. Anyen pa pèdi, epi ou pa bezwen fè anyen.',
    zone: 'lè Lès',
  },
  comma: ', ',
};

const pt: EmailWords = {
  signIn: {
    subject: 'Faça login na Bergeron Maps',
    preview: 'Seu link e seu código de login da Bergeron Maps. Eles funcionam só uma vez e expiram em uma hora.',
    body: 'Use o botão abaixo para fazer login. Não é preciso senha. O link funciona só uma vez e expira em uma hora.',
    welcome:
      'Boas-vindas. Use o botão abaixo para concluir a configuração do seu login. Não é preciso senha. O link funciona só uma vez e expira em uma hora.',
    button: 'Fazer login',
    orCode: 'Ou digite este código na página de login:',
    ignore:
      'Se você não pediu para fazer login, pode ignorar este e-mail. Ninguém consegue fazer login sem o link ou o código.',
    ignoreNew: 'Se você não pediu isso, pode ignorar este e-mail. Nada acontece se o link ou o código não for usado.',
  },
  questions: ['Dúvidas? Escreva para ', ''],
  access: {
    subject: (where) => `Novo acesso na Bergeron Maps: ${where}`,
    heading: 'Você recebeu acesso',
    canNow: (kind, where) =>
      kind === 'view'
        ? `Agora você pode ver os mapas na Bergeron Maps: ${where}.`
        : kind === 'manageAll'
          ? `Agora você pode gerenciar todos os sites desta empresa na Bergeron Maps: ${where}.`
          : `Agora você pode gerenciar na Bergeron Maps: ${where}.`,
    open: 'Abrir a Bergeron Maps',
    signInWith: (email) =>
      `Faça login com ${email}. Vamos enviar um link e um código de login para o seu e-mail, então não é preciso criar senha.`,
  },
  maintenance: {
    subject: (day) => `Manutenção programada: ${day}`,
    heading: 'Manutenção programada',
    when: (day, from, to) => `O Bergeron Maps passará por manutenção programada: ${day}, de ${from} até ${to}.`,
    during: 'Nesse período, o aplicativo e seus mapas podem não abrir. Nada é perdido e você não precisa fazer nada.',
    zone: 'horário do Leste',
  },
  comma: ', ',
};

export const EMAILS: Record<LanguageCode, EmailWords> = { en, es, zh, 'zh-Hant': zhHant, tl, vi, fr, ht, pt };

/** The words for a language code from outside (a request, user metadata), English when unknown. */
export const emailWords = (code: unknown): EmailWords =>
  typeof code === 'string' && Object.hasOwn(EMAILS, code) ? EMAILS[code as LanguageCode] : en;

/** The access email's plain text, also the message the Sites and people page offers to copy. */
export function accessText(w: EmailWords, kind: AccessKind, where: string, link: string, email: string): string {
  return `${w.access.canNow(kind, where)}\n\n${link}\n\n${w.access.signInWith(email)}`;
}
