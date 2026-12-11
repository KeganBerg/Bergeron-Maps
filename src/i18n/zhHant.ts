import type { Messages } from './en';
import { SYMBOLS } from './symbols/zhHant';
import { joinWith } from '../model/words';
import { SUPPORT_EMAIL } from '../support';

/**
 * Chinese, traditional characters, for readers from Taiwan and Hong Kong. Written
 * from zh.ts with Taiwan's standard wording (登入, 連結, 載入, 重新整理), which
 * Hong Kong readers also read easily. Machine-drafted: a native speaker should
 * review it before it's promised to customers (see docs/LANGUAGES.md).
 */

/** The same spacing rule as zh.ts: a space between Chinese and Latin letters or digits. */
const HAN = '\\u4e00-\\u9fff';
const spaced = (text: string) =>
  text
    .replace(new RegExp(`([${HAN}])([A-Za-z0-9(])`, 'g'), '$1 $2')
    .replace(new RegExp(`([A-Za-z0-9)])([${HAN}])`, 'g'), '$1 $2');
const z = (strings: TemplateStringsArray, ...values: (string | number)[]) =>
  spaced(strings.reduce((out, part, i) => out + part + (i < values.length ? String(values[i]) : ''), ''));

const span = (a: string, b: string) => (a === b ? a : z`${a}至${b}`);

export const zhHant: Messages = {
  words: {
    space: (label) => z`車位${label}`,
    spaceAlso: ['停車位', '车位', '停车位'],
    noNumber: '（無編號）',
    spot: '您選擇的位置',
    symbol: (key) => SYMBOLS[key],
    place: '地點',
    accessible: '無障礙',
    accessibleAlso: ['身障', '身心障礙', '殘障', '輪椅'],
    goesTo: (floors) => z`通往${floors}`,
    walkTo: (place) => z`步行至${place}`,
    goInside: (b) => z`進入${b}`,
    leave: (b) => z`離開${b}`,
    // "經由" (by way of) fits elevators, stairs, escalators and ramps alike. With no floor after it,
    // "經由…前往" would end mid-sentence, so a name that already says where it goes takes "使用" (use).
    take: (name) => z`使用${name}`,
    takeTo: (name, way, floor) =>
      way === 'up'
        ? z`經由${name}上樓至${floor}`
        : way === 'down'
          ? z`經由${name}下樓至${floor}`
          : z`經由${name}前往${floor}`,
    wayTo: (way, floor) => (way === 'up' ? z`上樓至${floor}` : way === 'down' ? z`下樓至${floor}` : z`前往${floor}`),
    places: '地點',
    row: (a, b) => z`車位排：${span(a, b)}`,
    parts: joinWith('，'),
    list: joinWith('、'),
    otherSpaces: (a, b) => z`其他車位：${span(a, b)}`,
  },
  language: '語言',

  loading: '載入中…',
  loadingMap: '正在載入地圖…',
  tryAgain: '重試',
  allMaps: '所有地圖',
  mapGone: '無法開啟此地圖，可能已被刪除。',
  notPublished: '此地圖尚未發布，或已被下架。請聯絡您的經理發布地圖。',
  loadFailed: '無法載入此地圖的最新版本。請檢查網路連線後重試。',
  mapUpdated: '地圖已更新為最新發布的版本。',

  previewBanner: '預覽：這是員工看到的畫面。',
  backToEditing: '返回編輯',
  backToEditor: '返回編輯器',
  draftWhen: (floor, when) => z`${floor}，草稿儲存於${when}`,
  updatedWhen: (floor, when) => z`${floor}，更新於${when}`,
  listButton: '車位和地點清單',
  listButtonTitle: '本層的車位和地點清單',
  refresh: '重新整理地圖',
  refreshTitle: '取得最新版本',

  mapOf: (floor) => z`${floor}的地圖。請使用搜尋框尋找車位或地點。`,
  showWholeFloor: '顯示整層',
  notesButton: '我的備註',
  notesTitle: '備註',
  notesPlaceholder: '例如：需要移動的車輛的車身號碼 (VIN)',
  notesPrivate: '僅儲存在此裝置上。',
  notesLimit: (n: number) => `備註最多 ${n} 個字元。`,
  notesErase: '清除',
  notesEraseAsk: '確定要清除備註嗎？',
  yes: '是',
  no: '否',
  youAreHere: '您在這裡',
  floorShown: (floor) => z`正在顯示${floor}。`,
  floorShownWithRoute: (floor) => z`正在顯示${floor}及路線。`,

  searchPlaceholder: '尋找車位，例如 B16',
  searchLabel: '尋找停車位',
  searchResults: '搜尋結果',
  noMatchFor: (q) => z`此地圖上沒有名為「${q}」的車位或地點。請核對編號後重試。`,
  noMatches: '沒有結果',
  manyResults: (n) => z`顯示${n}個結果。請輸入更多內容以縮小範圍。`,
  results: (n) => z`${n}個結果`,

  close: '關閉',
  goInside: '進入',
  directions: '路線',
  linkCopied: '連結已複製',
  shareLinkTo: (name) => z`分享${name}的連結`,
  shareThis: '分享此地點的連結',
  accessibleSpace: '無障礙車位',
  object: '項目',

  floors: '樓層',
  outside: '室外',
  backOutsideTo: (floor) => z`返回室外：${floor}`,
  allFloors: '所有樓層',
  allFloorsLabel: '所有樓層的側視圖',
  allFloorsTitle: '從側面查看所有樓層的疊放圖',

  listOf: (floor) => z`${floor}的車位和地點`,
  listCount: (n) => z`共${n}項。選擇一項即可在地圖上查看。`,
  listEmpty: '本層還沒有已命名的內容。',
  closeList: '關閉清單',

  sideView: '側視圖',
  sideViewOf: (building) => z`${building}側視圖`,
  tapAFloor: '點選樓層即可開啟。',
  closeSideView: '關閉側視圖',
  ramp: '坡道',
  stairs: '樓梯',
  escalator: '手扶梯',
  elevator: '電梯',
  yourRoute: '您的路線',
  noConnections: '地圖上還沒有連接這些樓層的坡道、樓梯或電梯。',
  shownNow: '目前顯示',
  spaceCount: (n) => z`${n}個車位`,
  open: (floor) => z`開啟${floor}`,

  directionsTo: (place) => z`前往${place}的路線`,
  whereFrom: '您從哪裡出發？',
  tapOnMap: '在地圖上點選您所在的位置',
  tapNow: '點選您現在所在的位置',
  whichFloor: '您在哪一層？',
  tapOnFloor: (floor: string) => `在${floor}點選您所在的位置`,
  cancel: '取消',
  to: (place) => z`前往${place}`,
  finding: '正在尋找路線…',
  alreadyThere: '您已在此處。',
  noWay: (from, noStairs) =>
    z`找不到從${from}到達該處的${noStairs ? '無樓梯' : ''}路線。地圖上可能缺少門、通道或樓層連接。請聯絡您的經理檢查地圖。`,
  changeStart: '變更起點',
  allowStairs: '允許走樓梯',
  avoidStairs: '避開樓梯',
  closeDirections: '關閉路線',
  routeSummary: (feet, minutes, from) => z`${feet}英尺，從${from}出發約需${minutes}分鐘`,
  walkLength: (floor, feet) => z`${floor}，${feet}英尺`,
  squeezed: '此處地圖上沒有人行通道，因此這條路線會從停放的車輛之間穿過。請注意安全。',

  sayPick: (place) => z`前往${place}的路線。您從哪裡出發？`,
  sayTap: '請在地圖上點選您所在的位置，或選擇「取消」從清單中選擇。',
  sayNoWay: (place, from) => z`找不到從${from}到${place}的路線。`,
  sayRoute: (place, feet, minutes, steps) => z`前往${place}的路線：${feet}英尺，約需${minutes}分鐘，共${steps}個步驟。`,
  saySideView: (n) => z`${n}個樓層的側視圖。選擇一個樓層即可開啟。`,
  sayList: (floor) => z`${floor}的車位和地點清單。`,

  publicFailed: '無法載入此地圖。請檢查網路連線後重試。',
  publicNone: '此連結下沒有公開的地圖。地圖可能已下線，或連結已變更。',

  homeLabel: 'Bergeron Maps 首頁',
  finishTitle: '完成登入',
  finishText: '在此裝置上登入 Bergeron Maps。',
  signedInTitle: '您已登入',
  signedInElsewhere: 'Bergeron Maps 已在您申請登入郵件的那個分頁中開啟。您可以關閉此分頁。',
  continueHere: '在此分頁繼續',
  signingIn: '正在登入…',
  checkEmail: '請查看您的電子郵件',
  sentTo: ['我們已將登入連結和驗證碼寄至 ', '。'],
  code: '驗證碼',
  signIn: '登入',
  differentEmail: '使用其他電子郵件',
  notInInbox: '收件匣中沒有嗎？請查看垃圾郵件。連結和驗證碼將在一小時後失效。',
  signInToSite: '登入以開啟您的場地',
  noPassword: '我們會用電子郵件寄給您登入連結，不需要密碼。',
  workEmail: '工作電子郵件',
  sending: '正在寄送…',
  emailMeLink: '用電子郵件寄送登入連結',
  tryWithoutAccount: '不需帳號，直接試用',
  enterEmail: '請輸入您的工作電子郵件地址。',
  enterCode: '請輸入郵件中的驗證碼（6 位數字）。',
  emailExample: 'name@company.com',
  signInProblem: (p) => {
    switch (p.kind) {
      case 'link':
        return '此登入連結無效。連結可能已過期或已被使用（部分公司的郵件系統會開啟連結進行掃描）。請輸入電子郵件以取得新連結，或輸入郵件中的驗證碼。';
      case 'badCode':
        return '驗證碼無效。請核對最新一封郵件中的驗證碼（每封新郵件都會取代先前的驗證碼），或重新寄送。';
      case 'unavailable':
        return '此處無法登入。';
      case 'tooMany':
        return '登入郵件寄送次數過多。請等待一分鐘後重試。';
      case 'wait':
        return z`登入郵件剛剛寄出。請等待${p.seconds}秒後再重新寄送。`;
      case 'sendFailed':
        return z`暫時無法寄送登入郵件。請幾分鐘後重試；如果問題仍然存在，請聯絡${SUPPORT_EMAIL}。`;
      case 'noAccount':
        return '此電子郵件尚未開通帳號。請聯絡您的經理或管理員新增。';
      case 'offline':
        return '無法連線到伺服器。請檢查網路連線後重試。';
      case 'other':
        return '發生問題。請檢查網路連線後重試。';
      case 'enterEmail':
        return zhHant.enterEmail;
      case 'enterCode':
        return zhHant.enterCode;
    }
  },

  // End User License Agreement and maintenance notice
  eulaTitle: '開始之前',
  eulaIntro:
    '請閱讀《終端使用者授權協議》。其中說明您可以如何使用 Bergeron Maps 及其中的地圖。選擇「我同意」即可繼續。',
  eulaChanged: '《終端使用者授權協議》已更新。請閱讀新版本。選擇「我同意」即可繼續使用 Bergeron Maps。',
  eulaRead: '閱讀協議',
  eulaEnglishOnly: '協議為英文版。',
  eulaAgree: '我同意',
  signOut: '登出',
  eulaFailed: '無法儲存您的選擇。請檢查網路連線後再試一次。',
  easternTime: '美國東部時間',
  maintenanceSoon: (day: string, from: string, to: string) =>
    `預定維護：${day}，${from} 至 ${to}。在此期間可能無法使用 Bergeron Maps。`,
  maintenanceNow: (to: string) => `正在維護，預計 ${to} 結束。部分功能可能暫時無法使用。`,
  hideNotice: '隱藏此通知',
};
