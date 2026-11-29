/**
 * 本地种子数据：Module / Lesson / Word 生成
 * - 课节数、每节词量 全部由 config.modules 驱动
 * - 支持「导入覆盖」：storage 中存在该课节的词表时优先使用
 */
const config = require('../config/index')
const storage = require('../utils/storage')
const util = require('../utils/util')
const { WORD_POOL } = require('./word-pool')
const { getOxfordRows } = require('./oxford-3000-5000-enriched')
const { getAcademic50007000 } = require('./academic-5000-7000')
const { getAcademic70009000 } = require('./academic-7000-9000')

const { getCetBasic, getCetHighFrequency } = require('./cet-libraries')

const { getCet6Basic } = require('./cet6-basic')

const LOCAL_LIBRARIES = {
  'cet6-basic': getCet6Basic,
  'cet4-basic': getCetBasic,
  'cet-high-frequency': getCetHighFrequency,
  'academic-5000-7000': getAcademic50007000,
  'academic-7000-9000': getAcademic70009000
}

const WORD_META = {}
WORD_POOL.forEach(function (item) {
  WORD_META[String(item.word || '').toLowerCase()] = item
})

const TOPICS = [
  '高频动词', '行为与变化', '态度与情感', '描述与评价', '因果与逻辑',
  '学术语体', '职场沟通', '社会话题', '科技与环境', '文化与教育'
]

const cache = {
  lessons: {},
  words: {}
}

function getModule(moduleId) {
  return config.modules.filter(function (m) { return m.id === moduleId })[0] || config.modules[0]
}

/** 构建模块（附带动态统计所需的静态字段） */
function buildModules() {
  return config.modules.map(function (m) {
    return Object.assign({}, m, {
      totalWords: m.totalWordCount || (m.lessonCount * m.wordsPerLesson),
      rangeText: m.range[0] + '–' + m.range[1]
    })
  })
}

/** 构建课节列表 */
function buildLessons(moduleId) {
  if (cache.lessons[moduleId]) return cache.lessons[moduleId]
  const mod = getModule(moduleId)
  const list = []
  const totalWords = mod.totalWordCount || (mod.lessonCount * mod.wordsPerLesson)
  for (let i = 1; i <= mod.lessonCount; i++) {
    const start = (i - 1) * mod.wordsPerLesson + 1
    const end = Math.min(totalWords, start + mod.wordsPerLesson - 1)
    list.push({
      id: mod.id + '_L' + i,
      moduleId: mod.id,
      index: i,
      title: 'Lesson ' + util.pad(i),
      topic: TOPICS[(i - 1) % TOPICS.length],
      wordCount: Math.max(0, end - start + 1),
      rangeText: start + '–' + end
    })
  }
  cache.lessons[moduleId] = list
  return list
}

function getLesson(lessonId) {
  const all = []
  config.modules.forEach(function (m) { all.push.apply(all, buildLessons(m.id)) })
  return all.filter(function (l) { return l.id === lessonId })[0]
}

/** 词频层级：用于词汇量测试分层抽题（1–5） */
function bandOf(lessonIndex, i) {
  return ((lessonIndex - 1) * 3 + i) % 5 + 1
}

function normalizeWord(row, lessonId, moduleId, i) {
  return {
    id: row.id || (lessonId + '_w' + (i + 1)),
    lessonId: lessonId,
    moduleId: moduleId,
    indexInLesson: i + 1,
    word: row.word,
    phonetic: row.phonetic || '',
    pos: row.pos || '',
    meaning: row.meaning || '',
    example: row.example || '',
    exampleCn: row.exampleCn || '',
    collocation: row.collocation || '',
    mnemonic: row.mnemonic || '',
    band: row.band || bandOf(1, i)
  }
}

/** 构建某课节的单词列表（50 词） */
function buildWords(lessonId) {
  if (cache.words[lessonId]) return cache.words[lessonId]
  const lesson = getLesson(lessonId)
  if (!lesson) return []
  const mod = getModule(lesson.moduleId)

  // 1) 导入覆盖优先
  const overrides = storage.get(config.storageKeys.wordOverride, {}) || {}
  if (overrides[lessonId] && overrides[lessonId].length) {
    const rows = overrides[lessonId].map(function (r, i) {
      return normalizeWord(r, lessonId, mod.id, i)
    })
    cache.words[lessonId] = rows
    return rows
  }

  // 2) 用户提供的 Oxford 3000–5000 进阶词表（严格保持原文件顺序）
  if (mod.source === 'oxford-3000-5000') {
    const start = (lesson.index - 1) * mod.wordsPerLesson
    const selected = getOxfordRows(start, mod.wordsPerLesson)
    const oxfordWords = selected.map(function (row, i) {
      const word = row.word
      const key = String(word).toLowerCase()
      const meta = Object.assign({}, WORD_META[key] || {}, row)
      return Object.assign({}, meta, {
        id: lessonId + '_w' + (i + 1),
        lessonId: lessonId,
        moduleId: mod.id,
        indexInLesson: i + 1,
        word: word,
        phonetic: meta.phonetic || '',
        pos: meta.pos || '',
        meaning: meta.meaning || '释义待补充',
        example: meta.example || '',
        exampleCn: meta.exampleCn || '',
        collocation: meta.collocation || '',
        mnemonic: meta.mnemonic || '',
        band: meta.band || bandOf(lesson.index, i)
      })
    })
    cache.words[lessonId] = oxfordWords
    return oxfordWords
  }

  // 3) 用户提供的学术考试进阶词库（完整本地释义、音标和双语例句）
  const getLocalRows = LOCAL_LIBRARIES[mod.source]
  if (getLocalRows) {
    const start = (lesson.index - 1) * mod.wordsPerLesson
    const selected = getLocalRows(start, mod.wordsPerLesson)
    const localWords = selected.map(function (row, i) {
      return Object.assign({}, row, {
        id: lessonId + '_w' + (i + 1),
        lessonId: lessonId,
        moduleId: mod.id,
        indexInLesson: i + 1,
        band: bandOf(lesson.index, i)
      })
    })
    cache.words[lessonId] = localWords
    return localWords
  }

  // 4) 示例词库轮转生成（保证同一课节内词条互不重复）
  const moduleIndex = Math.max(0, config.modules.findIndex(function (item) { return item.id === mod.id }))
  const offset = (moduleIndex * 17 + (lesson.index - 1) * mod.wordsPerLesson) % WORD_POOL.length
  const words = []
  for (let i = 0; i < mod.wordsPerLesson; i++) {
    const base = WORD_POOL[(offset + i) % WORD_POOL.length]
    words.push(Object.assign({}, base, {
      id: lessonId + '_w' + (i + 1),
      lessonId: lessonId,
      moduleId: mod.id,
      indexInLesson: i + 1,
      band: bandOf(lesson.index, i)
    }))
  }
  cache.words[lessonId] = words
  return words
}

/** 词汇量测试用：按 band 分组的全量词池 */
function buildBandPool() {
  const pool = {}
  config.vocab.bands.forEach(function (b) { pool[b.band] = [] })
  config.modules.forEach(function (m) {
    buildLessons(m.id).forEach(function (l) {
      buildWords(l.id).forEach(function (w) {
        if (!pool[w.band]) pool[w.band] = []
        pool[w.band].push(w)
      })
    })
  })
  return pool
}

function clearCache(lessonId) {
  if (lessonId) {
    delete cache.words[lessonId]
  } else {
    cache.words = {}
    cache.lessons = {}
  }
}

module.exports = {
  buildModules: buildModules,
  buildLessons: buildLessons,
  buildWords: buildWords,
  buildBandPool: buildBandPool,
  getLesson: getLesson,
  getModule: getModule,
  clearCache: clearCache
}
