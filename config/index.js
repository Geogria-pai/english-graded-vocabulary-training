/**
 * 全局配置
 * - 模块 / 课节数 / 每节词量 / 题量 / 通过线 均可在此配置
 * - useMock = true 时全部走本地 Mock（无服务端也可完整体验）
 * - useMock = false 时走 baseUrl 对应的后端接口（见 services/api.js）
 */

const modules = [
  {
    id: 'm_3000_5000',
    name: '3000–5000 进阶词库',
    subtitle: 'Oxford 5000 · 美式英语进阶',
    level: '进阶',
    range: [3000, 5000],
    lessonCount: 40,
    wordsPerLesson: 50,
    totalWordCount: 1996,
    source: 'oxford-3000-5000',
    color: '#d99a00',
    icon: '进',
    desc: '基于 Oxford 5000（排除 Oxford 3000）的1996个进阶词，按原文件顺序分为40节。',
    status: 'online'
  },
  {
    id: 'm_5000_7000',
    name: '5000–7000 学术考试进阶',
    subtitle: '学术阅读 · 标准化考试进阶',
    level: '高阶',
    range: [5000, 7000],
    lessonCount: 40,
    wordsPerLesson: 50,
    totalWordCount: 2000,
    source: 'academic-5000-7000',
    color: '#c48713',
    icon: '学',
    desc: '2000个学术与考试进阶词汇，按原文件顺序分为40节，每节50词。',
    status: 'online'
  },
  {
    id: 'm_7000_9000',
    name: '7000–9000 学术考试进阶',
    subtitle: '高阶阅读 · 学术表达提升',
    level: '高阶+',
    range: [7000, 9000],
    lessonCount: 40,
    wordsPerLesson: 50,
    totalWordCount: 2000,
    source: 'academic-7000-9000',
    color: '#9b7025',
    icon: '研',
    desc: '2000个高阶学术与考试词汇，按原文件顺序分为40节，每节50词。',
    status: 'online'
  },
{
    "id": "m_cet4_basic",
    "name": "四级基础单词",
    "subtitle": "四级阅读与听力基础词",
    "level": "基础",
    "range": [
        0,
        2000
    ],
    "lessonCount": 4,
    "wordsPerLesson": 50,
    "totalWordCount": 160,
    "source": "cet4-basic",
    "color": "#3b9b79",
    "icon": "基",
    "desc": "来自基础词表的176条记录，合并重复单词后共160词，保留原有词性、释义及美式音标。",
    "status": "online"
},
{
    "id": "m_cet_high_frequency",
    "name": "四六级高频词",
    "subtitle": "四六级必背 · 附原资料出现频数",
    "level": "高频",
    "range": [
        2000,
        6000
    ],
    "lessonCount": 4,
    "wordsPerLesson": 50,
    "totalWordCount": 200,
    "source": "cet-high-frequency",
    "color": "#467fd0",
    "icon": "频",
    "desc": "200个四六级高频词，保留原资料顺序、释义和出现频数。",
    "status": "online"
},
{
  "id": "m_cet6_basic",
  "name": "六级基础单词",
  "subtitle": "六级高频基础 · 阅读与学术表达",
  "level": "六级基础",
  "range": [
    4000,
    6000
  ],
  "lessonCount": 2,
  "wordsPerLesson": 50,
  "totalWordCount": 100,
  "source": "cet6-basic",
  "color": "#7865b5",
  "icon": "六",
  "desc": "100个六级词汇，按原资料排名分为2节，附美式音标、中文释义、双语例句及原资料频数。",
  "status": "online"
}
]

const config = {
  env: 'dev',
  /** 是否使用本地 Mock 数据（true = 纯前端可跑；false = 请求 baseUrl 后端） */
  useMock: true,
  /** 后端地址，useMock=false 时生效 */
  baseUrl: 'https://api.example.com/v1',
  requestTimeout: 10000,

  /** 每周学习报告：在微信公众平台配置订阅消息模板后填入 templateId */
  weeklyReport: {
    templateId: '',
    weekday: 1,
    hour: 10,
    timezone: 'Asia/Shanghai'
  },

  /** AI造句评改后台地址；部署 server/ai-sentence-check.js 后填写完整HTTPS地址 */
  aiSentence: {
    endpoint: ''
  },
  /** 学习规则 */
  study: {
    /** 每节测试抽题数 */
    quizCount: 10,
    /** 通过线（正确率） */
    passLine: 0.8,
    /** 测试方向：en2cn / cn2en / mixed */
    quizMode: 'mixed',
    /** 单词页每日目标词量 */
    dailyGoal: 50,
    /** 干扰项数量（四选一 = 3 个干扰项） */
    distractorCount: 3
  },

  /** 词汇量测试：分层抽题 20–30 题 */
  vocab: {
    minCount: 20,
    maxCount: 30,
    defaultCount: 25,
    /** 分层区间定义，用于估算词汇量 */
    bands: [
      { band: 1, label: '0–2000', span: 2000 },
      { band: 2, label: '2000–4000', span: 2000 },
      { band: 3, label: '4000–6000', span: 2000 },
      { band: 4, label: '6000–8000', span: 2000 },
      { band: 5, label: '8000–12000', span: 4000 }
    ],
    /** 估算区间浮动比例 */
    rangeRatio: 0.08
  },

  modules,

  storageKeys: {
    db: 'db_v1',
    openid: 'openid_v1',
    token: 'token_v1',
    offline: 'offline_queue_v1',
    lastResult: 'last_result_v1',
    wordOverride: 'word_override_v1',
    wordStatus: 'word_status_v1',
    wrongBook: 'wrong_book_v1',
    dailyDictation: 'daily_dictation_v1',
    dictationHistory: 'dictation_history_v1',
    weeklyReportSetting: 'weekly_report_setting_v1'
  }
}

module.exports = config
