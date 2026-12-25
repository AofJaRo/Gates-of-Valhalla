import type { Place } from './map'
import type { Language, Work } from '../types'
import type { Pose } from './office'

/** What each cat is there for: Claude leads, `subagent` is any other agent type. */
export type Trade =
  | 'lead'
  | 'Explore'
  | 'Plan'
  | 'general-purpose'
  | 'Antigravity'
  | 'subagent'

/**
 * All that the panel says, in one language. A sentence with a number in it is
 * whole here, as each language puts the number in a place of its own.
 */
export type Words = {
  language: string
  title: string
  opened: string
  /** What `/gates-of-valhalla` does, in the list of commands. */
  command: string
  jobs: Record<Work, string>

  /**
   * Each goes by a god's name, by which the person calls on it: a name added
   * here is one for `names.ts` to know. `name` and `duty` stand under a small
   * picture, a few letters each; `role` stands on its card.
   */
  cats: Record<Exclude<Trade, 'subagent'>, { name: string; role: string; duty: string }> & {
    subagent: { name: string; duty: string }
  }
  /**
   * `doing` stands on a card while the cat is at it; `noun` is what a step of
   * that kind is called, empty where no tool leads there.
   */
  poses: Record<Pose, { doing: string; noun: string }>
  using: (gear: string) => string
  working: string

  /** The islands of the map. */
  places: Record<Place, string>
  showMap: string
  showCards: string

  team: string
  needsLook: (cats: number) => string
  atWork: (cats: number) => string
  asleep: (cats: number) => string
  andMore: (cats: number) => string
  /** Of the jobs of one cat, the one that is looked at, and the ways to the others. */
  job: (at: number, jobs: number) => string
  jobBefore: string
  jobAfter: string
  showEarlier: (jobs: number) => string
  hideEarlier: string

  steps: (count: number) => string
  progress: (steps: number) => string
  stepsBefore: (count: number) => string
  showSteps: string
  hideSteps: string
  skill: string

  viewTranscript: string
  viewAnswer: string
  backToChat: string
  backToOffice: string
  pictures: string
  files: string
  noAnswer: string
  byCommand: string

  turnOn: string
  turnOff: string
  teamMode: string
  turnTeamOn: string
  turnTeamOff: string
  teamModeOn: string
  teamModeOff: string
  off: string
  on: string
  ready: string
  runningLow: string
  nothingLeft: string
  jobsUnderWay: (jobs: number) => string
  model: string
  automatic: string
  /** The two limits `agy usage` tells of: words only, no pictures. */
  fiveHours: string
  week: string
  painting: string
  usedUp: string
  readingQuota: string
  quotaUnread: string
  readAgain: string

  lasted: (minutes: number, seconds: number) => string
  tokens: (count: string) => string
  /** Stands beside the counter. */
  tokenUnit: string
  used: (count: string) => string
  split: (read: string, written: string, reread: string) => string
  /** The lead and its subagents; Antigravity is another account's. */
  teamUsed: (count: string) => string
  /** `time` is hours and minutes; `day` is there when it is not today. */
  resetsAt: (time: string, day?: Date) => string
  hasReset: string
}

const plural = (count: number, one: string): string =>
  `${count} ${one}${count === 1 ? '' : 's'}`

const TH_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
const TH_MONTHS =
  'ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.'.split(' ')

const th: Words = {
  language: 'ภาษา',
  title: 'Gates of Valhalla',
  opened: 'เปิดประตูวัลฮัลลาแล้ว',
  command: 'เปิดแผง Gates of Valhalla ที่แมวเทพแต่ละตัวแทน agent',
  jobs: {
    ask: 'Antigravity',
    image: 'Antigravity วาดภาพ',
    edit: 'Antigravity แก้ไฟล์',
  },

  cats: {
    lead: { name: 'ซุส', role: 'Claude', duty: 'หัวหน้าทีม' },
    Explore: { name: 'เฮอร์มีส', role: 'เทพผู้ส่งสาร', duty: 'ค้นหาไฟล์' },
    Plan: { name: 'มิเนอร์วา', role: 'เทพีแห่งปัญญา', duty: 'วางแผน' },
    'general-purpose': { name: 'ธอร์', role: 'เทพสายฟ้า', duty: 'งานทั่วไป' },
    Antigravity: { name: 'อพอลโล', role: 'Antigravity', duty: 'Antigravity' },
    subagent: { name: 'วัลแคน', duty: 'งานเฉพาะทาง' },
  },
  poses: {
    idle: { doing: 'งีบอยู่', noun: '' },
    thinking: { doing: 'กำลังคิด', noun: '' },
    reading: { doing: 'กำลังอ่าน', noun: 'อ่าน' },
    typing: { doing: 'กำลังรันคำสั่ง', noun: 'รันคำสั่ง' },
    writing: { doing: 'กำลังแก้ไฟล์', noun: 'แก้ไฟล์' },
    browsing: { doing: 'กำลังค้นเว็บ', noun: 'ค้นเว็บ' },
    delegating: { doing: 'กำลังส่งงานต่อ', noun: 'ส่งงาน' },
    studying: { doing: 'กำลังเปิดสกิล', noun: 'สกิล' },
    equipped: { doing: 'กำลังใช้ MCP', noun: 'MCP' },
    painting: { doing: 'กำลังวาดภาพ', noun: 'วาดภาพ' },
    asking: { doing: 'รอคำตอบจากคุณ', noun: 'ถามคุณ' },
    tinkering: { doing: 'กำลังใช้เครื่องมือ', noun: 'เครื่องมืออื่น' },
    done: { doing: 'เสร็จแล้ว', noun: '' },
    failed: { doing: 'หยุดกลางคัน', noun: '' },
  },
  using: gear => `กำลังใช้ ${gear}`,
  working: 'กำลังทำงาน',

  places: {
    hall: 'วิหารวัลฮัลลา',
    library: 'หอสมุด',
    forge: 'โรงตีเหล็ก',
    arena: 'ลานประลอง',
    harbour: 'ท่าเรือ',
    meadow: 'ทุ่งพักผ่อน',
  },
  showMap: 'ดูแบบแผนที่',
  showCards: 'ดูแบบการ์ด',

  team: 'ลูกทีม',
  needsLook: cats => `ต้องดู ${cats}`,
  atWork: cats => `กำลังทำงาน ${cats}`,
  asleep: cats => `หลับ ${cats}`,
  andMore: cats => `และอีก ${cats} ตัว`,
  job: (at, jobs) => `งาน ${at} จาก ${jobs}`,
  jobBefore: 'ก่อนหน้า',
  jobAfter: 'ถัดไป',
  showEarlier: jobs => `งานก่อนหน้า ${jobs} งาน`,
  hideEarlier: 'ซ่อนงานก่อนหน้า',

  steps: count => `${count} ขั้น`,
  progress: steps => (steps === 0 ? 'เพิ่งเริ่ม' : `ทำไปแล้ว ${steps} ขั้น`),
  stepsBefore: count => `ก่อนหน้านี้อีก ${count} ขั้น`,
  showSteps: 'ดูขั้นตอน',
  hideSteps: 'ซ่อนขั้นตอน',
  skill: 'สกิล',

  viewTranscript: 'ดูบทสนทนา',
  viewAnswer: 'ดูคำตอบ',
  backToChat: 'กลับแชทหลัก',
  backToOffice: 'กลับวัลฮัลลา',
  pictures: 'ภาพที่วาด',
  files: 'ไฟล์ที่แก้',
  noAnswer: 'หยุดไปก่อนจะได้คำตอบ',
  byCommand: 'จากคำสั่ง',

  turnOn: 'เปิด Antigravity',
  turnOff: 'ปิด Antigravity',
  teamMode: 'โหมดทีม',
  turnTeamOn: 'เปิดโหมดทีม',
  turnTeamOff: 'ปิดโหมดทีม',
  teamModeOn: 'ซุสแจกงานให้ทีม · ใช้โควตามากขึ้น',
  teamModeOff: 'ให้ซุสเลือกเอง',
  off: 'ปิดอยู่',
  on: 'เปิดอยู่',
  ready: 'พร้อมรับงาน',
  runningLow: 'โควตาใกล้หมด',
  nothingLeft: 'โควตาหมดแล้ว',
  jobsUnderWay: jobs => `กำลังทำงาน ${jobs} งาน`,
  model: 'โมเดล',
  automatic: 'อัตโนมัติ (ตามงาน)',
  fiveHours: 'ข้อความ · 5 ชม.',
  week: 'ข้อความ · สัปดาห์',
  painting: 'วาดภาพ',
  usedUp: 'หมด',
  readingQuota: 'กำลังอ่านโควตา…',
  quotaUnread: 'อ่านโควตาไม่ได้',
  readAgain: 'ลองใหม่',

  lasted: (minutes, seconds) =>
    minutes === 0 ? `${seconds} วิ` : `${minutes} นาที ${seconds} วิ`,
  tokens: count => `${count} โทเค็น`,
  tokenUnit: 'โทเค็น',
  used: count => `รอบนี้ใช้ ${count} โทเค็น`,
  split: (read, written, reread) =>
    `อ่านใหม่ ${read} · เขียน ${written} · อ่านซ้ำ ${reread}`,
  teamUsed: count => `Claude ทั้งทีม ${count} โทเค็น`,
  resetsAt: (time, day) =>
    day === undefined
      ? `รีเซ็ต ${time} น.`
      : `รีเซ็ต ${TH_DAYS[day.getDay()]} ${day.getDate()} ${TH_MONTHS[day.getMonth()]} ${time} น.`,
  hasReset: 'รีเซ็ตแล้ว',
}

const EN_DAYS = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')
const EN_MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')

const en: Words = {
  language: 'Language',
  title: 'Gates of Valhalla',
  opened: 'The gates of Valhalla are open',
  command: 'Open Gates of Valhalla, where a cat god stands for each agent',
  jobs: {
    ask: 'Antigravity',
    image: 'Antigravity paints',
    edit: 'Antigravity edits files',
  },

  cats: {
    lead: { name: 'Zeus', role: 'Claude', duty: 'Team lead' },
    Explore: { name: 'Hermes', role: 'Messenger god', duty: 'Finds files' },
    Plan: { name: 'Minerva', role: 'Goddess of wisdom', duty: 'Plans' },
    'general-purpose': { name: 'Thor', role: 'Thunder god', duty: 'Any task' },
    Antigravity: { name: 'Apollo', role: 'Antigravity', duty: 'Antigravity' },
    subagent: { name: 'Vulcan', duty: 'Special jobs' },
  },
  poses: {
    idle: { doing: 'Napping', noun: '' },
    thinking: { doing: 'Thinking', noun: '' },
    reading: { doing: 'Reading', noun: 'Read' },
    typing: { doing: 'Running a command', noun: 'Run' },
    writing: { doing: 'Editing files', noun: 'Edit' },
    browsing: { doing: 'Searching the web', noun: 'Web' },
    delegating: { doing: 'Handing work on', noun: 'Delegate' },
    studying: { doing: 'Opening a skill', noun: 'Skill' },
    equipped: { doing: 'Using MCP', noun: 'MCP' },
    painting: { doing: 'Painting', noun: 'Paint' },
    asking: { doing: 'Needs your answer', noun: 'Ask you' },
    tinkering: { doing: 'Using a tool', noun: 'Other tools' },
    done: { doing: 'Done', noun: '' },
    failed: { doing: 'Stopped midway', noun: '' },
  },
  using: gear => `Using ${gear}`,
  working: 'Working',

  places: {
    hall: 'Valhalla hall',
    library: 'Library',
    forge: 'Forge',
    arena: 'Arena',
    harbour: 'Harbour',
    meadow: 'Meadow',
  },
  showMap: 'View map',
  showCards: 'View cards',

  team: 'Team',
  needsLook: cats => `Needs a look ${cats}`,
  atWork: cats => `Working ${cats}`,
  asleep: cats => `Asleep ${cats}`,
  andMore: cats => `and ${cats} more`,
  job: (at, jobs) => `Job ${at} of ${jobs}`,
  jobBefore: 'Previous',
  jobAfter: 'Next',
  showEarlier: jobs => `Earlier work (${jobs})`,
  hideEarlier: 'Hide earlier work',

  steps: count => plural(count, 'step'),
  progress: steps => (steps === 0 ? 'Just started' : `${plural(steps, 'step')} so far`),
  stepsBefore: count => `${plural(count, 'step')} before these`,
  showSteps: 'View steps',
  hideSteps: 'Hide steps',
  skill: 'Skill',

  viewTranscript: 'View conversation',
  viewAnswer: 'View answer',
  backToChat: 'Back to main chat',
  backToOffice: 'Back to Valhalla',
  pictures: 'Pictures made',
  files: 'Files changed',
  noAnswer: 'It stopped before it gave an answer.',
  byCommand: 'from a command',

  turnOn: 'Turn Antigravity on',
  turnOff: 'Turn Antigravity off',
  teamMode: 'Team mode',
  turnTeamOn: 'Turn team mode on',
  turnTeamOff: 'Turn team mode off',
  teamModeOn: 'Zeus shares out the work · uses more quota',
  teamModeOff: 'Up to Zeus',
  off: 'Off',
  on: 'On',
  ready: 'Ready for work',
  runningLow: 'Quota running low',
  nothingLeft: 'Quota used up',
  jobsUnderWay: jobs => `${plural(jobs, 'job')} under way`,
  model: 'Model',
  automatic: 'Automatic (by task)',
  fiveHours: 'Text · 5 hours',
  week: 'Text · week',
  painting: 'Pictures',
  usedUp: 'Used up',
  readingQuota: 'Reading the quota…',
  quotaUnread: 'Quota could not be read',
  readAgain: 'Try again',

  lasted: (minutes, seconds) =>
    minutes === 0 ? `${seconds}s` : `${minutes}m ${seconds}s`,
  tokens: count => `${count} tokens`,
  tokenUnit: 'tokens',
  used: count => `Used ${count} tokens`,
  split: (read, written, reread) =>
    `Read ${read} · Written ${written} · Reread ${reread}`,
  teamUsed: count => `Claude team total ${count} tokens`,
  resetsAt: (time, day) =>
    day === undefined
      ? `Resets ${time}`
      : `Resets ${EN_DAYS[day.getDay()]} ${day.getDate()} ${EN_MONTHS[day.getMonth()]} ${time}`,
  hasReset: 'Has reset',
}

const ja: Words = {
  language: '言語',
  title: 'Gates of Valhalla',
  opened: 'ヴァルハラの門を開きました',
  command: 'エージェントをネコの神々で表示する Gates of Valhalla を開く',
  jobs: {
    ask: 'Antigravity',
    image: 'Antigravity 画像作成',
    edit: 'Antigravity ファイル編集',
  },

  cats: {
    lead: { name: 'ゼウス', role: 'Claude', duty: 'リーダー' },
    Explore: { name: 'ヘルメス', role: '伝令の神', duty: 'ファイル検索' },
    Plan: { name: 'ミネルヴァ', role: '知恵の女神', duty: '計画' },
    'general-purpose': { name: 'トール', role: '雷神', duty: '作業全般' },
    Antigravity: { name: 'アポロ', role: 'Antigravity', duty: 'Antigravity' },
    subagent: { name: 'ウルカヌス', duty: '専門作業' },
  },
  poses: {
    idle: { doing: 'お昼寝中', noun: '' },
    thinking: { doing: '考え中', noun: '' },
    reading: { doing: '読み取り中', noun: '読み取り' },
    typing: { doing: 'コマンド実行中', noun: 'コマンド' },
    writing: { doing: 'ファイル編集中', noun: '編集' },
    browsing: { doing: 'ウェブ検索中', noun: 'ウェブ検索' },
    delegating: { doing: '作業を依頼中', noun: '依頼' },
    studying: { doing: 'スキルを確認中', noun: 'スキル' },
    equipped: { doing: 'MCPを使用中', noun: 'MCP' },
    painting: { doing: '画像を作成中', noun: '画像作成' },
    asking: { doing: 'あなたの回答待ち', noun: '質問' },
    tinkering: { doing: 'ツールを使用中', noun: 'その他のツール' },
    done: { doing: '完了', noun: '' },
    failed: { doing: '途中で停止', noun: '' },
  },
  using: gear => `${gear} を使用中`,
  working: '作業中',

  places: {
    hall: 'ヴァルハラ神殿',
    library: '図書館',
    forge: '鍛冶場',
    arena: '闘技場',
    harbour: '港',
    meadow: '休息の草原',
  },
  showMap: '地図で見る',
  showCards: 'カードで見る',

  team: 'チーム',
  needsLook: cats => `要確認 ${cats}`,
  atWork: cats => `作業中 ${cats}`,
  asleep: cats => `睡眠中 ${cats}`,
  andMore: cats => `ほか ${cats} 匹`,
  job: (at, jobs) => `${jobs} 件中 ${at} 件目`,
  jobBefore: '前へ',
  jobAfter: '次へ',
  showEarlier: jobs => `以前の作業 ${jobs} 件`,
  hideEarlier: '以前の作業を隠す',

  steps: count => `${count} 手順`,
  progress: steps => (steps === 0 ? '開始したところ' : `これまで ${steps} 手順`),
  stepsBefore: count => `この前に ${count} 手順`,
  showSteps: '手順を見る',
  hideSteps: '手順を隠す',
  skill: 'スキル',

  viewTranscript: '会話を見る',
  viewAnswer: '回答を見る',
  backToChat: 'メインチャットへ戻る',
  backToOffice: 'ヴァルハラへ戻る',
  pictures: '作成した画像',
  files: '変更したファイル',
  noAnswer: '回答が出る前に停止しました',
  byCommand: 'コマンドから',

  turnOn: 'Antigravity をオンにする',
  turnOff: 'Antigravity をオフにする',
  teamMode: 'チームモード',
  turnTeamOn: 'チームモードをオンにする',
  turnTeamOff: 'チームモードをオフにする',
  teamModeOn: 'ゼウスが仕事を分担 · 利用枠の消費増',
  teamModeOff: 'ゼウスにおまかせ',
  off: 'オフ',
  on: 'オン',
  ready: '待機中',
  runningLow: '残りの利用枠わずか',
  nothingLeft: '利用枠の上限に到達',
  jobsUnderWay: jobs => `${jobs} 件作業中`,
  model: 'モデル',
  automatic: '自動(作業に合わせる)',
  fiveHours: 'テキスト 5時間',
  week: 'テキスト 週',
  painting: '画像',
  usedUp: '上限到達',
  readingQuota: '残量を確認中…',
  quotaUnread: '残量を取得できません',
  readAgain: '再試行',

  lasted: (minutes, seconds) =>
    minutes === 0 ? `${seconds}秒` : `${minutes}分${seconds}秒`,
  tokens: count => `${count} トークン`,
  tokenUnit: 'トークン',
  used: count => `今回 ${count} トークン使用`,
  split: (read, written, reread) =>
    `読込 ${read} · 出力 ${written} · 再読 ${reread}`,
  teamUsed: count => `Claude チーム合計 ${count} トークン`,
  resetsAt: (time, day) =>
    day === undefined
      ? `${time} にリセット`
      : `${day.getMonth() + 1}月${day.getDate()}日(${'日月火水木金土'[day.getDay()]}) ${time} にリセット`,
  hasReset: 'リセット済み',
}

const zh: Words = {
  language: '语言',
  title: 'Gates of Valhalla',
  opened: '英灵殿之门已打开',
  command: '打开 Gates of Valhalla，用猫神代表每个 agent',
  jobs: {
    ask: 'Antigravity',
    image: 'Antigravity 绘图',
    edit: 'Antigravity 编辑文件',
  },

  cats: {
    lead: { name: '宙斯', role: 'Claude', duty: '队长' },
    Explore: { name: '赫尔墨斯', role: '信使之神', duty: '查找文件' },
    Plan: { name: '密涅瓦', role: '智慧女神', duty: '制定计划' },
    'general-purpose': { name: '托尔', role: '雷神', duty: '通用任务' },
    Antigravity: { name: '阿波罗', role: 'Antigravity', duty: 'Antigravity' },
    subagent: { name: '伏尔甘', duty: '专项任务' },
  },
  poses: {
    idle: { doing: '打盹中', noun: '' },
    thinking: { doing: '思考中', noun: '' },
    reading: { doing: '正在阅读', noun: '阅读' },
    typing: { doing: '正在运行命令', noun: '运行命令' },
    writing: { doing: '正在编辑文件', noun: '编辑' },
    browsing: { doing: '正在搜索网页', noun: '搜索网页' },
    delegating: { doing: '正在分派任务', noun: '分派' },
    studying: { doing: '正在查看技能', noun: '技能' },
    equipped: { doing: '正在使用 MCP', noun: 'MCP' },
    painting: { doing: '正在绘图', noun: '绘图' },
    asking: { doing: '等待你的回答', noun: '提问' },
    tinkering: { doing: '正在使用工具', noun: '其他工具' },
    done: { doing: '已完成', noun: '' },
    failed: { doing: '中途停止', noun: '' },
  },
  using: gear => `正在使用 ${gear}`,
  working: '工作中',

  places: {
    hall: '英灵殿',
    library: '图书馆',
    forge: '铁匠铺',
    arena: '竞技场',
    harbour: '港口',
    meadow: '休憩草地',
  },
  showMap: '查看地图',
  showCards: '查看卡片',

  team: '团队',
  needsLook: cats => `需查看 ${cats}`,
  atWork: cats => `工作中 ${cats}`,
  asleep: cats => `睡眠中 ${cats}`,
  andMore: cats => `还有 ${cats} 只`,
  job: (at, jobs) => `第 ${at} 项，共 ${jobs} 项`,
  jobBefore: '上一项',
  jobAfter: '下一项',
  showEarlier: jobs => `之前的任务 ${jobs} 个`,
  hideEarlier: '隐藏之前的任务',

  steps: count => `${count} 步`,
  progress: steps => (steps === 0 ? '刚刚开始' : `已进行 ${steps} 步`),
  stepsBefore: count => `此前还有 ${count} 步`,
  showSteps: '查看步骤',
  hideSteps: '隐藏步骤',
  skill: '技能',

  viewTranscript: '查看对话',
  viewAnswer: '查看回答',
  backToChat: '返回主对话',
  backToOffice: '返回英灵殿',
  pictures: '生成的图片',
  files: '修改的文件',
  noAnswer: '在给出回答之前就停止了',
  byCommand: '来自命令',

  turnOn: '开启 Antigravity',
  turnOff: '关闭 Antigravity',
  teamMode: '团队模式',
  turnTeamOn: '开启团队模式',
  turnTeamOff: '关闭团队模式',
  teamModeOn: '宙斯分派工作 · 消耗更多额度',
  teamModeOff: '由宙斯决定',
  off: '已关闭',
  on: '已开启',
  ready: '随时可用',
  runningLow: '额度即将用完',
  nothingLeft: '额度已用完',
  jobsUnderWay: jobs => `正在处理 ${jobs} 个任务`,
  model: '模型',
  automatic: '自动（按任务）',
  fiveHours: '文本 · 5 小时',
  week: '文本 · 每周',
  painting: '绘图',
  usedUp: '已用完',
  readingQuota: '正在读取额度…',
  quotaUnread: '无法读取额度',
  readAgain: '重试',

  lasted: (minutes, seconds) =>
    minutes === 0 ? `${seconds}秒` : `${minutes}分${seconds}秒`,
  tokens: count => `${count} tokens`,
  tokenUnit: 'tokens',
  used: count => `本轮用了 ${count} tokens`,
  split: (read, written, reread) =>
    `读取 ${read} · 输出 ${written} · 重读 ${reread}`,
  teamUsed: count => `Claude 团队合计 ${count} tokens`,
  resetsAt: (time, day) =>
    day === undefined
      ? `${time} 重置`
      : `${day.getMonth() + 1}月${day.getDate()}日 周${'日一二三四五六'[day.getDay()]} ${time} 重置`,
  hasReset: '已重置',
}

const ko: Words = {
  language: '언어',
  title: 'Gates of Valhalla',
  opened: '발할라의 문이 열렸습니다',
  command: '에이전트를 고양이 신으로 보여 주는 Gates of Valhalla 열기',
  jobs: {
    ask: 'Antigravity',
    image: 'Antigravity 그림 작업',
    edit: 'Antigravity 파일 편집',
  },

  cats: {
    lead: { name: '제우스', role: 'Claude', duty: '팀장' },
    Explore: { name: '헤르메스', role: '전령의 신', duty: '파일 찾기' },
    Plan: { name: '미네르바', role: '지혜의 여신', duty: '계획' },
    'general-purpose': { name: '토르', role: '천둥의 신', duty: '모든 작업' },
    Antigravity: { name: '아폴로', role: 'Antigravity', duty: 'Antigravity' },
    subagent: { name: '불카누스', duty: '전문 작업' },
  },
  poses: {
    idle: { doing: '낮잠 중', noun: '' },
    thinking: { doing: '생각 중', noun: '' },
    reading: { doing: '읽는 중', noun: '읽기' },
    typing: { doing: '명령 실행 중', noun: '명령' },
    writing: { doing: '파일 편집 중', noun: '편집' },
    browsing: { doing: '웹 검색 중', noun: '웹 검색' },
    delegating: { doing: '작업 맡기는 중', noun: '위임' },
    studying: { doing: '스킬 확인 중', noun: '스킬' },
    equipped: { doing: 'MCP 사용 중', noun: 'MCP' },
    painting: { doing: '그림 그리는 중', noun: '그림' },
    asking: { doing: '답변 기다리는 중', noun: '질문' },
    tinkering: { doing: '도구 사용 중', noun: '기타 도구' },
    done: { doing: '완료', noun: '' },
    failed: { doing: '도중에 중단됨', noun: '' },
  },
  using: gear => `${gear} 사용 중`,
  working: '작업 중',

  places: {
    hall: '발할라 신전',
    library: '도서관',
    forge: '대장간',
    arena: '경기장',
    harbour: '항구',
    meadow: '쉼터 초원',
  },
  showMap: '지도로 보기',
  showCards: '카드로 보기',

  team: '팀원',
  needsLook: cats => `확인 필요 ${cats}`,
  atWork: cats => `작업 중 ${cats}`,
  asleep: cats => `자는 중 ${cats}`,
  andMore: cats => `외 ${cats}마리`,
  job: (at, jobs) => `작업 ${at}/${jobs}`,
  jobBefore: '이전',
  jobAfter: '다음',
  showEarlier: jobs => `이전 작업 ${jobs}건`,
  hideEarlier: '이전 작업 숨기기',

  steps: count => `${count}단계`,
  progress: steps => (steps === 0 ? '방금 시작' : `지금까지 ${steps}단계`),
  stepsBefore: count => `이전 ${count}단계`,
  showSteps: '단계 보기',
  hideSteps: '단계 숨기기',
  skill: '스킬',

  viewTranscript: '대화 보기',
  viewAnswer: '답변 보기',
  backToChat: '메인 대화로 돌아가기',
  backToOffice: '발할라로 돌아가기',
  pictures: '만든 이미지',
  files: '변경한 파일',
  noAnswer: '답변을 내기 전에 중단되었습니다',
  byCommand: '명령으로 실행',

  turnOn: 'Antigravity 켜기',
  turnOff: 'Antigravity 끄기',
  teamMode: '팀 모드',
  turnTeamOn: '팀 모드 켜기',
  turnTeamOff: '팀 모드 끄기',
  teamModeOn: '일을 나눠 맡김 · 한도 더 사용',
  teamModeOff: '제우스가 결정',
  off: '꺼짐',
  on: '켜짐',
  ready: '작업 준비 완료',
  runningLow: '할당량이 얼마 남지 않음',
  nothingLeft: '할당량 소진됨',
  jobsUnderWay: jobs => `${jobs}건 작업 중`,
  model: '모델',
  automatic: '자동(작업에 맞춤)',
  fiveHours: '텍스트 · 5시간',
  week: '텍스트 · 1주',
  painting: '그림',
  usedUp: '소진됨',
  readingQuota: '한도 확인 중…',
  quotaUnread: '한도를 읽을 수 없음',
  readAgain: '다시 시도',

  lasted: (minutes, seconds) =>
    minutes === 0 ? `${seconds}초` : `${minutes}분 ${seconds}초`,
  tokens: count => `${count} 토큰`,
  tokenUnit: '토큰',
  used: count => `이번에 ${count} 토큰 사용`,
  split: (read, written, reread) =>
    `새로 읽음 ${read} · 출력 ${written} · 다시 읽음 ${reread}`,
  teamUsed: count => `Claude 팀 합계 ${count} 토큰`,
  resetsAt: (time, day) =>
    day === undefined
      ? `${time} 초기화`
      : `${day.getMonth() + 1}월 ${day.getDate()}일(${'일월화수목금토'[day.getDay()]}) ${time} 초기화`,
  hasReset: '초기화됨',
}

/**
 * To add a language: name it in `Language`, write its table, list it here and
 * in `LANGUAGES`, and teach `names.ts` how it spells the cats.
 */
export const WORDS: Record<Language, Words> = { th, en, ja, zh, ko }

/** Each by its own name, so that it is found from any other. */
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'th', label: 'ไทย' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
  { value: 'zh', label: '中文' },
  { value: 'ko', label: '한국어' },
]

/** What was kept or picked, where it is a language there is; else Thai. */
export const languageOf = (kept: unknown): Language =>
  LANGUAGES.find(({ value }) => value === kept)?.value ?? 'th'
