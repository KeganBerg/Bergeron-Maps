import type { CustomerWords } from './types';

export const vi: CustomerWords = {
  hello: (first) => (first ? `Chào ${first},` : 'Xin chào,'),
  team: 'Đội ngũ Bergeron Maps',
  welcomeAboard: 'Chào mừng bạn,',
  thanks: 'Xin cảm ơn,',
  helpHeading: 'Chúng tôi luôn sẵn sàng hỗ trợ',
  helpBody: (phone, email) => `Hãy gọi cho chúng tôi theo số ${phone}, gửi email tới ${email}, hoặc trả lời email này.`,
  helpNoReply: (phone, email) => `Hãy gọi cho chúng tôi theo số ${phone} hoặc gửi email tới ${email}.`,
  days: (n) => `${n} ngày`,
  locations: (n) => `${n} cơ sở`,
  perMonth: (amount) => `${amount} mỗi tháng`,

  order: {
    heading: 'Đơn hàng của bạn',
    company: 'Công ty',
    locations: 'Số cơ sở',
    newLocations: 'Cơ sở mới',
    contract: 'Hợp đồng',
    contractValue: (m) => `${m} tháng, trả theo tháng`,
    monthlyFee: 'Phí hằng tháng',
    monthlyStarts: 'Bắt đầu 30 ngày sau khi bạn thanh toán',
  },
  signInLink: {
    once: 'Nút này đăng nhập cho bạn một lần, trong vòng một giờ. Sau đó, hãy đăng nhập bằng địa chỉ email này và chúng tôi sẽ gửi cho bạn liên kết mới. Không cần nhớ mật khẩu.',
    withEmail: (email) =>
      `Hãy đăng nhập bằng địa chỉ email này (${email}) và chúng tôi sẽ gửi cho bạn liên kết đăng nhập. Không cần nhớ mật khẩu.`,
    onceShort: 'Nút này đăng nhập cho bạn một lần, trong vòng một giờ. Sau đó, hãy đăng nhập như bình thường.',
    usual: 'Hãy đăng nhập bằng địa chỉ email bạn dùng cho Bergeron Maps.',
  },

  welcome: {
    subject: 'Chào mừng bạn đến với Bergeron Maps',
    preview: 'Tài khoản của bạn đã mở. Đây là các bước đầu tiên.',
    heading: 'Chào mừng bạn đến với Bergeron Maps',
    intro: (company) => `Cảm ơn bạn đã chọn Bergeron Maps. Tài khoản của ${company} đã mở và sẵn sàng cho bạn.`,
    button: 'Đăng nhập và bắt đầu',
    stepsHeading: 'Các bước đầu tiên',
    steps: () => [
      ['Đặt tên cho công ty và cơ sở của bạn', 'Thêm tên và địa chỉ của từng cơ sở.'],
      [
        'Dựng bản đồ đầu tiên',
        'Trả lời bốn câu hỏi và chúng tôi sẽ xếp các hàng, hoặc bắt đầu từ ảnh chụp bản phác thảo vẽ tay của bạn.',
      ],
      ['Đăng bản đồ', 'Các thay đổi của bạn là bản nháp cho đến khi bạn đăng.'],
      ['In bảng QR', 'In một bảng cho mỗi tầng. Khách quét mã để mở bản đồ của bạn.'],
      ['Cấp quyền truy cập cho nhóm của bạn', 'Chia sẻ mã cơ sở, hoặc thêm quản lý bằng email.'],
    ],
    checklist:
      'Danh sách trên trang chủ sẽ hướng dẫn bạn từng bước. Các video hướng dẫn ngắn nằm trong mục Đào tạo ở thanh bên.',
  },
  moreLocations: {
    subject: (n) =>
      n === 1 ? 'Cơ sở Bergeron Maps mới của bạn đã sẵn sàng' : `${n} cơ sở Bergeron Maps mới của bạn đã sẵn sàng`,
    preview: () => 'Cảm ơn bạn đã đặt hàng. Đây là cách thêm cơ sở mới.',
    heading: (n) => (n === 1 ? 'Cơ sở mới của bạn đã sẵn sàng' : `${n} cơ sở mới của bạn đã sẵn sàng`),
    intro: (company, n) => `Cảm ơn bạn đã phát triển cùng Bergeron Maps. ${company} giờ có thể thêm ${n} cơ sở nữa.`,
    button: () => 'Thêm cơ sở mới',
    stepsHeading: () => 'Cách thêm',
    steps: () => [
      ['Mở Cơ sở và nhân sự', 'Mục này nằm ở thanh bên.'],
      ['Nhấn Thêm cơ sở', 'Đặt tên và nhập địa chỉ cho từng cơ sở.'],
      ['Dựng bản đồ và đăng', 'Sau đó in bảng QR cho từng tầng.'],
    ],
  },
  overdue: {
    subject: (days) => `Quá hạn thanh toán: còn ${days} trước khi dịch vụ Bergeron Maps của bạn bị dừng`,
    preview: (days) => `Hãy thanh toán trong ${days} để bản đồ của bạn tiếp tục hoạt động.`,
    heading: (days) => `Quá hạn thanh toán: còn ${days}`,
    couldNot: (amount, company) =>
      `Chúng tôi không thu được khoản phí hằng tháng ${amount} cho dịch vụ Bergeron Maps của ${company}.`,
    willStop: (days) => `Nếu không thanh toán trong ${days}, dịch vụ của bạn sẽ bị dừng.`,
    whatStops:
      'Nhóm của bạn sẽ không mở được bản đồ, và liên kết bản đồ công khai sẽ không hoạt động cho đến khi thanh toán xong. Không có gì bị xóa.',
    amountDue: 'Số tiền cần trả',
    payBy: 'Hạn thanh toán',
    pay: 'Thanh toán ngay',
    note: 'Bạn có thể thanh toán bằng thẻ khác trên trang đó. Đã thanh toán rồi? Xin cảm ơn, bạn có thể bỏ qua email này.',
  },
  paused: {
    subject: 'Dịch vụ Bergeron Maps của bạn đang tạm dừng',
    preview: 'Bản đồ của bạn tạm tắt cho đến khi thanh toán xong. Không có gì bị xóa.',
    heading: 'Dịch vụ Bergeron Maps của bạn đang tạm dừng',
    body: 'Chúng tôi không thu được khoản thanh toán của bạn, nên dịch vụ đang tạm dừng: nhóm của bạn không mở được bản đồ, và liên kết bản đồ công khai không hoạt động. Không có gì bị xóa.',
    back: 'Mọi thứ sẽ trở lại ngay khi thanh toán xong.',
    amountDue: 'Số tiền cần trả',
    pay: 'Thanh toán ngay',
    open: 'Mở Bergeron Maps',
    mistake: 'Bạn nghĩ đây là nhầm lẫn? Hãy trả lời email này.',
  },
  term: {
    tell: (email) => `Hãy trả lời email này hoặc viết tới ${email}.`,
    headsUp: {
      subject: (f) => `Kỳ hạn Bergeron Maps của bạn kết thúc vào ${f.ends}`,
      heading: (f) => `Kỳ hạn của bạn kết thúc sau ${f.daysLeft} ngày`,
      lines: (f) => [
        `Kỳ hạn ${f.months} tháng của ${f.company} (${f.where}) kết thúc vào <strong>${f.ends}</strong>.`,
        `Kỳ hạn tự động gia hạn thêm ${f.months} tháng với cùng mức giá, ${f.price}. Bạn không cần làm gì.`,
        `Nếu bạn không muốn gia hạn, hãy báo cho chúng tôi trước <strong>${f.noticeBy}</strong>. ${f.tell}`,
      ],
    },
    lastCall: {
      subject: (f) => `Nhắc lần cuối: kỳ hạn Bergeron Maps của bạn gia hạn vào ${f.ends}`,
      heading: (f) => `Kỳ hạn của bạn gia hạn sau ${f.daysLeft} ngày`,
      lines: (f) => [
        `Kỳ hạn ${f.months} tháng của ${f.company} (${f.where}) kết thúc vào <strong>${f.ends}</strong>. Sau đó một kỳ hạn ${f.months} tháng mới tự động bắt đầu, với giá ${f.price}.`,
        `Nếu bạn không muốn gia hạn, hãy báo cho chúng tôi trước <strong>${f.noticeBy}</strong>, tức là trong ${f.daysToNotice} ngày nữa. ${f.tell}`,
        'Nếu bạn muốn giữ bản đồ, bạn không cần làm gì.',
      ],
    },
    renewed: {
      subject: () => 'Kỳ hạn Bergeron Maps của bạn đã được gia hạn',
      heading: () => 'Kỳ hạn của bạn đã được gia hạn',
      lines: (f) => [
        `Một kỳ hạn ${f.months} tháng mới cho ${f.company} (${f.where}) đã bắt đầu vào ${f.begins}. Kỳ hạn kết thúc vào <strong>${f.ends}</strong>.`,
        `Giá vẫn là ${f.price}. Mỗi hóa đơn hằng tháng cho biết kỳ hạn còn bao nhiêu tháng.`,
        'Cảm ơn bạn đã tiếp tục đồng hành cùng chúng tôi.',
      ],
    },
  },
  unfinished: {
    subject: 'Đơn hàng Bergeron Maps của bạn chưa hoàn tất',
    preview: 'Chưa có khoản nào bị trừ. Lựa chọn của bạn đã được lưu.',
    heading: 'Đơn hàng của bạn chưa hoàn tất',
    started: (company) =>
      `Bạn đã bắt đầu một đơn hàng${company ? ` cho ${company}` : ''} trên bergeronmaps.com nhưng chưa thanh toán xong, nên chưa có khoản nào bị trừ.`,
    ifStill: 'Nếu bạn vẫn muốn có bản đồ, nút bên dưới sẽ mở đơn hàng với các lựa chọn đã điền sẵn.',
    button: 'Hoàn tất đơn hàng',
    onlyOnce: 'Đây là lời nhắc duy nhất chúng tôi gửi về đơn hàng này.',
  },
  quote: {
    subject: 'Báo giá Bergeron Maps của bạn',
    preview: 'Đây là báo giá bạn yêu cầu, kèm liên kết để đặt hàng.',
    heading: 'Báo giá Bergeron Maps của bạn',
    intro: 'Đây là báo giá bạn đã yêu cầu trên bergeronmaps.com.',
    setup: (n, each) => (n === 1 ? 'Thiết lập, 1 cơ sở' : `Thiết lập, ${n} cơ sở, mỗi cơ sở ${each}`),
    oneTime: (total) => `${total} một lần`,
    monthly: 'Dịch vụ hằng tháng',
    monthlyValue: (perMonth) => `${perMonth}, bắt đầu 30 ngày sau khi thanh toán phí thiết lập`,
    term: 'Kỳ hạn',
    termValue: (m) => `${m} tháng`,
    assisted: 'Hỗ trợ thiết lập',
    assistedValue: 'Đã bao gồm: chúng tôi giúp dựng các bản đồ đầu tiên',
    due: 'Thanh toán khi đặt hàng',
    button: 'Mở đơn hàng này',
    note: 'Nút này mở đơn hàng với các lựa chọn này, sẵn sàng để thanh toán.',
  },
};
