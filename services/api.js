/**
 * 接口服务层（唯一数据出入口）
 * ------------------------------------------------------------------
 * useMock = true  ：走本地 Mock（可完整体验，无需服务端）
 * useMock = false ：走 config.baseUrl 的后端 REST 接口（接口契约见 README 注释）
 *
 * 后端接口清单（与下方函数一一对应）：
 *   POST   /auth/login              { code }                      -> { openid, token, user }
 *   GET    /users/me                                              -> User
 *   PATCH  /users/me                { dailyGoal, ... }            -> User
 *   GET    /config                                                -> { modules, study, vocab }
 *   GET    /modules                                               -> Module[]
 *   GET    /modules/:id/lessons                                   -> Lesson[]
 *   GET    /lessons/:id/words                                     -> { lesson, words }
 *   POST   /study-records           { lessonId, wordsViewed, duration } -> StudyRecord
 *   GET    /study-records?lessonId=                               -> StudyRecord[]
 *   POST   /quiz/generate           { lessonId, count, mode }     -> Question[]
 *   POST   /quiz/submit             { lessonId, answers, duration }-> TestRecord
 *   GET    /test-records?lessonId=                                -> TestRecord[]
 *   GET    /vocab-test/questions?count=                           -> Question[]
 *   POST   /vocab-test/submit       { answers }                   -> VocabTestRecord
 *   GET    /vocab-test/records                                    -> VocabTestRecord[]
 *   POST   /admin/import            (multipart file)              -> { imported }
 */
const config = require('../config/index')
const request = require('../utils/request')
const offline = require('../utils/offline')
const storage = require('../utils/storage')
const util = require('../utils/util')
const seed = require('../mock/seed')
const db = require('../mock/db')

/* ---------------- 公共 ---------------- */

function delay(ms) {
  return util.sleep(config.env === 'dev' ? (ms === undefined ? 120 : ms) : 0)
}

function isMock() {
  return config.useMock
}

function openid() {
  let id = ''
  try {
    const app = getApp()
    id = (app && app.globalData && app.globalData.openid) || ''
  } catch (e) {}
  return id || storage.get(config.storageKeys.openid, '') || 'guest'
}

/**
 * Mock 分支统一包装：保证「同步抛错」也变成 rejected Promise，
 * 调用方可以统一用 .catch 处理（含弱网落本地队列）
 */
function mock(fn) {
  return Promise.resolve().then(function () {
    return fn()
  })
}

function saveLocalResult(recordId, result) {
  const map = storage.get(config.storageKeys.lastResult, {}) || {}
  map[recordId] = result
  storage.set(config.storageKeys.lastResult, map)
}

function getLocalResult(recordId) {
  const map = storage.get(config.storageKeys.lastResult, {}) || {}
  return map[recordId]
}

/* ---------------- 登录 / 用户 ---------------- */

function login() {
  if (isMock()) {
    // 开发者工具未配置登录态时降级为本地 code，保证流程可跑通
    return util.wxLogin().catch(function () {
      return { code: 'dev_code' }
    }).then(function (res) {
      const code = res.code || 'mock_code'
      let id = storage.get(config.storageKeys.openid, '')
      if (!id) {
        id = 'o_mock_' + Math.random().toString(36).slice(2, 12)
        storage.set(config.storageKeys.openid, id)
      }
      const user = db.upsertUser(id, { lastLoginAt: util.now() })
      return delay().then(function () {
        return { openid: id, token: 'mock_token_' + code.slice(0, 6), user: user }
      })
    })
  }
  return util.wxLogin().then(function (res) {
    return request.request({ url: '/auth/login', method: 'POST', data: { code: res.code } })
  }).then(function (data) {
    storage.set(config.storageKeys.openid, data.openid)
    storage.set(config.storageKeys.token, data.token)
    return data
  })
}

function getProfile() {
  if (isMock()) return delay().then(function () { return db.findOne('users', function (u) { return u.openid === openid() }) })
  return request.request({ url: '/users/me' })
}

function updateProfile(patch) {
  if (isMock()) {
    const user = db.upsertUser(openid(), patch)
    return delay(60).then(function () { return user })
  }
  return request.request({ url: '/users/me', method: 'POST', data: patch })
}

/* ---------------- 模块 / 课节 / 单词 ---------------- */

function progressOfModule(moduleId) {
  const lessons = seed.buildLessons(moduleId)
  const passed = {}
  db.query('testRecords', function (r) { return r.moduleId === moduleId && r.passed }).forEach(function (r) {
    passed[r.lessonId] = true
  })
  return {
    lessonTotal: lessons.length,
    lessonDone: Object.keys(passed).length,
    percent: lessons.length ? Math.round(Object.keys(passed).length * 100 / lessons.length) : 0,
    passedMap: passed
  }
}

function getModules() {
  if (isMock()) {
    return delay().then(function () {
      return seed.buildModules().map(function (m) {
        return Object.assign({}, m, { progress: progressOfModule(m.id) })
      })
    })
  }
  return request.request({ url: '/modules' })
}

function getLessons(moduleId) {
  if (isMock()) {
    return delay().then(function () {
      const passedMap = progressOfModule(moduleId).passedMap
      const viewed = {}
      db.query('studyRecords', function (r) { return r.moduleId === moduleId }).forEach(function (r) {
        viewed[r.lessonId] = Math.max(viewed[r.lessonId] || 0, r.wordsViewed || 0)
      })
      const best = {}
      db.query('testRecords', function (r) { return r.moduleId === moduleId }).forEach(function (r) {
        best[r.lessonId] = Math.max(best[r.lessonId] || 0, r.score || 0)
      })
      return seed.buildLessons(moduleId).map(function (l) {
        const v = viewed[l.id] || 0
        return Object.assign({}, l, {
          passed: !!passedMap[l.id],
          bestScore: best[l.id] || 0,
          wordsViewed: v,
          status: passedMap[l.id] ? 'passed' : (v > 0 ? 'learning' : 'todo'),
          percent: Math.round(v * 100 / l.wordCount)
        })
      })
    })
  }
  return request.request({ url: '/modules/' + moduleId + '/lessons' })
}

function getLessonWords(lessonId) {
  if (isMock()) {
    return delay().then(function () {
      const words = seed.buildWords(lessonId)
      const lesson = seed.getLesson(lessonId)
      const statusMap = (storage.get(config.storageKeys.wordStatus, {}) || {})[lessonId] || {}
      return { lesson: lesson, words: words, statusMap: statusMap }
    })
  }
  return request.request({ url: '/lessons/' + lessonId + '/words' })
}

function saveWordStatus(lessonId, statusMap) {
  const all = storage.get(config.storageKeys.wordStatus, {}) || {}
  all[lessonId] = statusMap
  storage.set(config.storageKeys.wordStatus, all)
  return true
}

function saveStudyRecord(payload) {
  const row = Object.assign({
    openid: openid(),
    lessonId: payload.lessonId,
    moduleId: payload.moduleId,
    wordsViewed: payload.wordsViewed || 0,
    totalWords: payload.totalWords || 0,
    duration: payload.duration || 0,
    date: util.today()
  }, payload)
  if (isMock()) {
    return delay(60).then(function () { return db.insert('studyRecords', row) })
  }
  return request.request({ url: '/study-records', method: 'POST', data: row })
}

/* ---------------- 四选一测试 ---------------- */

function optionText(word, type) {
  return (type === 'cn2en' || type === 'audio2en') ? word.word : word.meaning
}

function makeQuestion(word, pool, mode, index) {
  const hasMeaning = word.meaning && word.meaning !== '释义待补充'
  const type = hasMeaning
    ? (mode === 'mixed' ? (Math.random() < 0.5 ? 'en2cn' : 'cn2en') : mode)
    : 'audio2en'
  const seenOptions = {}
  seenOptions[optionText(word, type)] = true
  function distinctOption(w) {
    const text = optionText(w, type)
    if (!text || seenOptions[text] || w.word === word.word) return false
    seenOptions[text] = true
    return true
  }
  const others = pool.filter(distinctOption)
  if (others.length < config.study.distractorCount) {
    const bands = seed.buildBandPool()
    Object.keys(bands).forEach(function (key) {
      others.push.apply(others, bands[key].filter(distinctOption))
    })
  }
  const distractors = util.sample(others, config.study.distractorCount)
  const options = [{
    key: 'A', text: optionText(word, type), wordId: word.id, correct: true
  }].concat(distractors.map(function (w, i) {
    return { key: 'BCD'.charAt(i), text: optionText(w, type), wordId: w.id, correct: false }
  }))
  const shuffled = util.shuffle(options)
  const answer = shuffled.filter(function (o) { return o.correct })[0].key
  return {
    id: util.uuid('q'),
    index: index + 1,
    lessonId: word.lessonId,
    type: type,
    wordId: word.id,
    word: word.word,
    phonetic: word.phonetic,
    pos: word.pos,
    meaning: word.meaning,
    example: word.example,
    exampleCn: word.exampleCn,
    band: word.band,
    stem: type === 'audio2en' ? '听发音，选择正确单词' : (type === 'en2cn' ? word.word : word.meaning),
    stemTip: type === 'audio2en' ? '点击下方按钮可以重播' : (type === 'en2cn' ? word.phonetic : word.pos),
    options: shuffled,
    answer: answer
  }
}

function generateQuiz(lessonId, opts) {
  const options = opts || {}
  const count = options.count || config.study.quizCount
  const mode = options.mode || config.study.quizMode
  if (isMock()) {
    return mock(function () {
      return delay().then(function () {
        const words = seed.buildWords(lessonId)
        const picked = util.sample(words, Math.min(count, words.length))
        return {
          lessonId: lessonId,
          questions: picked.map(function (w, i) { return makeQuestion(w, words, mode, i) })
        }
      })
    })
  }
  return request.request({
    url: '/quiz/generate', method: 'POST',
    data: { lessonId: lessonId, count: count, mode: mode }
  })
}

/** 本地（离线）计算结果：与后端返回结构保持一致 */
function buildLocalResult(payload) {
  const answers = payload.answers || []
  const total = answers.length
  const correctCount = answers.filter(function (a) { return a.correct }).length
  const score = total ? Math.round(correctCount * 100 / total) : 0
  const passed = total ? (correctCount / total) >= config.study.passLine : false
  const wrongList = answers.filter(function (a) { return !a.correct }).map(function (a) {
    const right = (a.options || []).filter(function (o) { return o.key === a.answer })[0] || {}
    const mine = (a.options || []).filter(function (o) { return o.key === a.choice })[0] || {}
    return {
      wordId: a.wordId,
      type: a.type,
      word: a.word || a.stem,
      meaning: a.meaning || '',
      stem: a.stem,
      correctText: right.text || '',
      yourText: mine.text || '未作答',
      phonetic: a.phonetic || ''
    }
  })
  const recordId = util.uuid('tr')
  return {
    recordId: recordId,
    lessonId: payload.lessonId,
    moduleId: payload.moduleId,
    score: score,
    correctCount: correctCount,
    total: total,
    passed: passed,
    passLine: Math.round(config.study.passLine * 100),
    duration: payload.duration || 0,
    wrongList: wrongList,
    pending: true,
    createdAt: util.now()
  }
}

/**
 * 交卷：成功 -> 返回成绩；失败（弱网/超时）-> 本地暂存队列并返回本地成绩
 */
function submitQuiz(payload, fromQueue) {
  if (!fromQueue) {
    recordWrongWords((payload.answers || []).filter(function (item) { return !item.correct }), 'quiz')
  }
  // 弱网兜底：本地算分 + 入队，待联网重放
  const fallback = function () {
    const result = buildLocalResult(payload)
    if (!fromQueue) {
      offline.enqueue('quiz', payload, (payload.moduleId || '') + ' ' + (payload.lessonId || ''))
    }
    saveLocalResult(result.recordId, result)
    return result
  }

  if (isMock()) {
    return mock(function () {
      return delay(200).then(function () {
        const result = buildLocalResult(payload)
        result.pending = false
        const lesson = seed.getLesson(payload.lessonId)
        const record = db.insert('testRecords', {
          openid: openid(),
          lessonId: payload.lessonId,
          moduleId: payload.moduleId,
          lessonTitle: lesson ? lesson.title : '',
          score: result.score,
          correctCount: result.correctCount,
          total: result.total,
          passed: result.passed,
          duration: result.duration,
          date: util.today()
        })
        result.recordId = record.id
        saveLocalResult(result.recordId, result)
        return result
      })
    }).catch(function (err) {
      if (!err || !err.offline || fromQueue) throw err
      return fallback()
    })
  }

  return request.request({ url: '/quiz/submit', method: 'POST', data: payload })
    .then(function (data) {
      saveLocalResult(data.recordId, data)
      return data
    })
    .catch(function (err) {
      if (!err || !err.offline || fromQueue) throw err
      return fallback()
    })
}

function getTestRecords(params) {
  const p = params || {}
  if (isMock()) {
    return delay(60).then(function () {
      return db.query('testRecords', function (r) {
        if (p.lessonId && r.lessonId !== p.lessonId) return false
        if (p.openid && r.openid !== p.openid) return false
        return true
      }).sort(function (a, b) { return b.createdAt - a.createdAt })
    })
  }
  return request.request({ url: '/test-records', data: p })
}

function getResult(recordId) {
  const local = getLocalResult(recordId)
  if (local) return Promise.resolve(local)
  if (isMock()) {
    const r = db.findOne('testRecords', function (x) { return x.id === recordId })
    return Promise.resolve(r || null)
  }
  return request.request({ url: '/test-records/' + recordId })
}

/* ---------------- 词汇量测试 ---------------- */

function getVocabQuestions(count) {
  const total = util.clamp(count || config.vocab.defaultCount, config.vocab.minCount, config.vocab.maxCount)
  if (isMock()) {
    return mock(function () {
      return delay().then(function () {
        const pool = seed.buildBandPool()
        const bands = config.vocab.bands
        const perBand = Math.ceil(total / bands.length)
        const questions = []
        bands.forEach(function (b) {
          const list = pool[b.band] || []
          if (!list.length) return
          util.sample(list, Math.min(perBand, list.length)).forEach(function (w) {
            questions.push(makeQuestion(w, list, 'en2cn', questions.length))
          })
        })
        return util.shuffle(questions).slice(0, total)
      })
    })
  }
  return request.request({ url: '/vocab-test/questions', data: { count: total } })
}

function estimateVocab(answers) {
  const bands = config.vocab.bands
  const stat = bands.map(function (b) {
    const list = answers.filter(function (a) { return a.band === b.band })
    const correct = list.filter(function (a) { return a.correct }).length
    return {
      band: b.band,
      label: b.label,
      span: b.span,
      total: list.length,
      correct: correct,
      rate: list.length ? correct / list.length : 0
    }
  })
  const estimated = Math.round(stat.reduce(function (s, b) { return s + b.span * b.rate }, 0))
  const ratio = config.vocab.rangeRatio
  const low = Math.max(0, Math.round((estimated * (1 - ratio)) / 100) * 100)
  const high = Math.round((estimated * (1 + ratio)) / 100) * 100
  return { estimated: estimated, low: low, high: high, bandStats: stat }
}

function recommendModules(low, high) {
  return seed.buildModules().map(function (m) {
    const overlap = Math.min(high, m.range[1]) - Math.max(low, m.range[0])
    const distance = overlap > 0 ? 0 : Math.min(Math.abs(low - m.range[1]), Math.abs(m.range[0] - high))
    return Object.assign({}, m, {
      overlap: overlap,
      distance: distance,
      match: overlap > 0 ? Math.round(overlap * 100 / (m.range[1] - m.range[0])) : 0
    })
  }).sort(function (a, b) {
    if (b.overlap !== a.overlap) return b.overlap - a.overlap
    return a.distance - b.distance
  })
}

function submitVocabTest(payload, fromQueue) {
  const fallback = function () {
    const answers = payload.answers || []
    const est = estimateVocab(answers)
    const result = Object.assign({}, est, {
      recordId: util.uuid('vt'),
      correctCount: answers.filter(function (a) { return a.correct }).length,
      total: answers.length,
      recommend: recommendModules(est.low, est.high),
      pending: true
    })
    if (!fromQueue) offline.enqueue('vocab', payload, '词汇量测试')
    saveLocalResult(result.recordId, result)
    return result
  }

  if (isMock()) {
    return mock(function () {
      return delay(200).then(function () {
        const answers = payload.answers || []
        const est = estimateVocab(answers)
        const recommend = recommendModules(est.low, est.high)
        const record = db.insert('vocabTestRecords', {
          openid: openid(),
          estimated: est.estimated,
          low: est.low,
          high: est.high,
          correctCount: answers.filter(function (a) { return a.correct }).length,
          total: answers.length,
          bandStats: est.bandStats,
          recommendModuleId: recommend.length ? recommend[0].id : '',
          date: util.today()
        })
        db.upsertUser(openid(), {
          vocabEstimate: est.estimated,
          recommendModuleId: record.recommendModuleId
        })
        const result = Object.assign({}, est, {
          recordId: record.id,
          recommend: recommend,
          correctCount: record.correctCount,
          total: record.total,
          pending: false
        })
        saveLocalResult(result.recordId, result)
        return result
      })
    }).catch(function (err) {
      if (!err || !err.offline || fromQueue) throw err
      return fallback()
    })
  }
  return request.request({ url: '/vocab-test/submit', method: 'POST', data: payload })
    .then(function (data) {
      saveLocalResult(data.recordId, data)
      return data
    })
    .catch(function (err) {
      if (!err || !err.offline || fromQueue) throw err
      return fallback()
    })
}

function getVocabRecords() {
  if (isMock()) {
    return delay(60).then(function () {
      return db.query('vocabTestRecords', function (r) { return r.openid === openid() })
        .sort(function (a, b) { return b.createdAt - a.createdAt })
    })
  }
  return request.request({ url: '/vocab-test/records' })
}

/* ---------------- 首页聚合 ---------------- */

function getHomeSummary() {
  if (isMock()) {
    return Promise.all([getProfile(), getModules()]).then(function (r) {
      const user = r[0] || {}
      const modules = r[1]
      const todayRecords = db.query('studyRecords', function (row) {
        return row.openid === openid() && row.date === util.today()
      })
      const summary = {
        todayWords: todayRecords.reduce(function (sum, row) { return sum + (row.wordsViewed || 0) }, 0)
      }
      let nextLesson = null
      for (let i = 0; i < modules.length && !nextLesson; i++) {
        const mod = modules[i]
        const passedMap = mod.progress.passedMap
        const lessons = seed.buildLessons(mod.id)
        for (let j = 0; j < lessons.length; j++) {
          if (!passedMap[lessons[j].id]) {
            nextLesson = Object.assign({}, lessons[j], { moduleName: mod.name, moduleColor: mod.color })
            break
          }
        }
        if (!nextLesson && lessons.length) {
          nextLesson = Object.assign({}, lessons[0], { moduleName: mod.name, moduleColor: mod.color })
        }
      }
      const testCount = db.query('testRecords', function (x) { return x.openid === openid() }).length
      return {
        user: user,
        summary: summary,
        nextLesson: nextLesson,
        modules: modules,
        totalTests: testCount,
        pendingCount: offline.size()
      }
    })
  }
  return request.request({ url: '/home/summary' })
}

/* ---------------- 周报 / 错题本 / 每日听写 ---------------- */

function saveDictationResult(result) {
  const list = storage.get(config.storageKeys.dictationHistory, []) || []
  list.push(Object.assign({
    id: util.uuid('dic'),
    date: util.today(),
    createdAt: util.now()
  }, result || {}))
  storage.set(config.storageKeys.dictationHistory, list.slice(-100))
  return list[list.length - 1]
}

function getWeeklyReportSetting() {
  return Object.assign({
    enabled: false,
    subscribed: false,
    pushText: '每周一 10:00',
    updatedAt: 0
  }, storage.get(config.storageKeys.weeklyReportSetting, {}) || {})
}

function setWeeklyReportEnabled(enabled, subscribed) {
  const setting = {
    enabled: !!enabled,
    subscribed: !!subscribed,
    pushText: '每周一 10:00',
    updatedAt: util.now()
  }
  storage.set(config.storageKeys.weeklyReportSetting, setting)
  if (isMock()) return Promise.resolve(setting)
  return request.request({
    url: '/weekly-report/subscription',
    method: 'POST',
    data: {
      enabled: setting.enabled,
      subscribed: setting.subscribed,
      templateId: config.weeklyReport.templateId,
      weekday: config.weeklyReport.weekday,
      hour: config.weeklyReport.hour,
      timezone: config.weeklyReport.timezone
    }
  }).then(function () { return setting })
}

function previousWeekRange() {
  const today = util.today()
  const date = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)))
  const daysSinceMonday = (date.getDay() + 6) % 7
  const end = util.addDays(today, -daysSinceMonday - 1)
  return { start: util.addDays(end, -6), end: end }
}

function inDateRange(date, range) {
  return date && date >= range.start && date <= range.end
}

function getWeeklyReport() {
  const range = previousWeekRange()
  const userId = openid()
  const studyRecords = db.query('studyRecords', function (row) {
    return row.openid === userId && inDateRange(row.date, range)
  })
  const testRecords = db.query('testRecords', function (row) {
    return row.openid === userId && inDateRange(row.date, range)
  })
  const dictationRecords = (storage.get(config.storageKeys.dictationHistory, []) || []).filter(function (row) {
    return inDateRange(row.date, range)
  })

  const lessonBest = {}
  const activeDates = {}
  let duration = 0
  studyRecords.forEach(function (row) {
    const key = row.date + ':' + row.lessonId
    lessonBest[key] = Math.max(lessonBest[key] || 0, row.wordsViewed || 0)
    duration += row.duration || 0
    activeDates[row.date] = true
  })
  testRecords.forEach(function (row) { activeDates[row.date] = true })
  dictationRecords.forEach(function (row) { activeDates[row.date] = true })

  const learnedWords = Object.keys(lessonBest).reduce(function (sum, key) { return sum + lessonBest[key] }, 0)
  const testTotal = testRecords.length
  const testAverage = testTotal
    ? Math.round(testRecords.reduce(function (sum, row) { return sum + (row.score || 0) }, 0) / testTotal)
    : 0
  const bestScore = testTotal
    ? Math.max.apply(null, testRecords.map(function (row) { return row.score || 0 }))
    : 0
  const dictationTotal = dictationRecords.reduce(function (sum, row) { return sum + (row.total || 0) }, 0)
  const dictationCorrect = dictationRecords.reduce(function (sum, row) { return sum + (row.correctCount || 0) }, 0)
  const dictationAccuracy = dictationTotal ? Math.round(dictationCorrect * 100 / dictationTotal) : 0
  const activeDays = Object.keys(activeDates).length
  let summary = '上周还没有学习记录，本周从认识第一个单词开始吧。'
  if (activeDays > 0) {
    summary = '上周学习 ' + activeDays + ' 天，完成 ' + learnedWords + ' 个单词的学习。'
    if (dictationTotal) summary += ' 听写正确率 ' + dictationAccuracy + '%。'
  }

  return {
    startDate: range.start,
    endDate: range.end,
    activeDays: activeDays,
    learnedWords: learnedWords,
    studyMinutes: Math.round(duration / 60),
    testCount: testTotal,
    testAverage: testAverage,
    bestScore: bestScore,
    dictationCount: dictationRecords.length,
    dictationTotal: dictationTotal,
    dictationAccuracy: dictationAccuracy,
    knownWords: getKnownWords().length,
    wrongWords: getWrongBook().length,
    summary: summary
  }
}

function wrongKey(item) {
  return String((item && (item.word || item.wordId || item.id)) || '').toLowerCase()
}

function hydrateWord(item) {
  const row = item || {}
  let source = {}
  if (row.lessonId) {
    const list = seed.buildWords(row.lessonId)
    source = list.filter(function (word) {
      return word.id === row.wordId || word.id === row.id || word.word === row.word
    })[0] || {}
  }
  return Object.assign({}, source, row)
}

function recordWrongWords(items, source) {
  const book = storage.get(config.storageKeys.wrongBook, {}) || {}
  ;(items || []).forEach(function (item) {
    const word = hydrateWord(item)
    const key = wrongKey(word)
    if (!key || !word.word) return
    const previous = book[key] || {}
    book[key] = {
      key: key,
      wordId: word.wordId || word.id || previous.wordId || '',
      lessonId: word.lessonId || previous.lessonId || '',
      moduleId: word.moduleId || previous.moduleId || '',
      word: word.word,
      phonetic: word.phonetic || previous.phonetic || '',
      pos: word.pos || previous.pos || '',
      meaning: word.meaning || previous.meaning || '',
      example: word.example || previous.example || '',
      exampleCn: word.exampleCn || previous.exampleCn || '',
      wrongCount: (previous.wrongCount || 0) + 1,
      source: source || previous.source || 'quiz',
      lastWrongAt: util.now(),
      lastWrongDate: util.today()
    }
  })
  storage.set(config.storageKeys.wrongBook, book)
  return getWrongBook()
}

function getWrongBook() {
  const book = storage.get(config.storageKeys.wrongBook, {}) || {}
  return Object.keys(book).map(function (key) { return book[key] })
    .sort(function (a, b) { return (b.lastWrongAt || 0) - (a.lastWrongAt || 0) })
}

function removeWrongWord(key) {
  const book = storage.get(config.storageKeys.wrongBook, {}) || {}
  delete book[String(key || '').toLowerCase()]
  storage.set(config.storageKeys.wrongBook, book)
  return getWrongBook()
}

function clearWrongBook() {
  storage.set(config.storageKeys.wrongBook, {})
  return []
}

function getKnownWords() {
  const statusByLesson = storage.get(config.storageKeys.wordStatus, {}) || {}
  const result = []
  const seen = {}
  Object.keys(statusByLesson).forEach(function (lessonId) {
    const map = statusByLesson[lessonId] || {}
    seed.buildWords(lessonId).forEach(function (word) {
      if (map[word.id] !== 'known' || seen[word.id]) return
      seen[word.id] = true
      result.push(word)
    })
  })
  return result
}

/** 返回用户已经学习过的全部单词（浏览进度 + 任意手动标记）。 */
function getLearnedWords() {
  const statusByLesson = storage.get(config.storageKeys.wordStatus, {}) || {}
  const viewedByLesson = {}
  db.query('studyRecords', function (row) {
    return row.openid === openid()
  }).forEach(function (row) {
    viewedByLesson[row.lessonId] = Math.max(viewedByLesson[row.lessonId] || 0, row.wordsViewed || 0)
  })

  const lessonIds = {}
  Object.keys(statusByLesson).forEach(function (lessonId) { lessonIds[lessonId] = true })
  Object.keys(viewedByLesson).forEach(function (lessonId) { lessonIds[lessonId] = true })
  const result = []
  const seen = {}
  Object.keys(lessonIds).forEach(function (lessonId) {
    const map = statusByLesson[lessonId] || {}
    const viewed = viewedByLesson[lessonId] || 0
    seed.buildWords(lessonId).forEach(function (word, index) {
      if (index >= viewed && !map[word.id]) return
      const key = String(word.word || '').toLowerCase()
      if (!key || seen[key]) return
      seen[key] = true
      result.push(Object.assign({}, word, { lessonId: lessonId, status: map[word.id] || 'learned' }))
    })
  })
  return result
}

function containsWord(sentence, word) {
  const escaped = String(word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return escaped ? new RegExp('(^|[^A-Za-z])' + escaped + '([^A-Za-z]|$)', 'i').test(sentence) : false
}

/**
 * AI 造句检查。配置 HTTPS 后台时调用真正的 AI；未配置时返回明确标识的本地预检。
 */
function checkSentence(payload) {
  const words = (payload.words || []).filter(function (item) { return item && item.word })
  const sentence = String(payload.sentence || '').trim()
  if (config.aiSentence && config.aiSentence.endpoint) {
    return request.request({
      url: config.aiSentence.endpoint,
      method: 'POST',
      data: { words: words, sentence: sentence },
      retry: 0,
      timeout: 30000
    })
  }

  const missing = words.filter(function (item) {
    return !containsWord(sentence, item.word)
  }).map(function (item) { return item.word })
  const startsUppercase = /^[A-Z]/.test(sentence)
  const endsWithPunctuation = /[.!?]$/.test(sentence)
  const corrections = []
  if (missing.length) corrections.push('句子中还没有使用：' + missing.join('、'))
  if (!startsUppercase) corrections.push('句首建议使用大写字母。')
  if (!endsWithPunctuation) corrections.push('句末请加句号、问号或感叹号。')
  const score = Math.max(0, 100 - missing.length * 25 - (startsUppercase ? 0 : 10) - (endsWithPunctuation ? 0 : 10))
  const labels = words.map(function (item) { return item.word }).join(' and ')
  const corrected = sentence
    ? sentence.charAt(0).toUpperCase() + sentence.slice(1) + (endsWithPunctuation ? '' : '.')
    : ''
  return Promise.resolve({
    mode: 'demo',
    isCorrect: corrections.length === 0,
    score: score,
    feedbackCn: missing.length ? '先把选中的单词都放进句子，再检查拼写和标点。' : '已完成基础检查；接入 AI 后可进一步检查语法、语义和自然度。',
    corrections: corrections,
    correctedSentence: corrected,
    exampleSentence: 'My teacher asked me to use ' + labels + ' in one clear sentence.',
    exampleTranslation: '老师让我把这些单词用在一个清楚的句子里。',
    usedWords: words.map(function (item) { return item.word }).filter(function (word) { return missing.indexOf(word) < 0 }),
    missingWords: missing
  })
}

function getDailyDictation(count) {
  const limit = count || 20
  const date = util.today()
  const known = getKnownWords()
  const byId = {}
  known.forEach(function (word) { byId[word.id] = word })
  const saved = storage.get(config.storageKeys.dailyDictation, {}) || {}
  let words = []
  if (saved.date === date && Array.isArray(saved.wordIds)) {
    words = saved.wordIds.map(function (id) { return byId[id] }).filter(Boolean)
  }
  if (!words.length && known.length) {
    words = util.sample(known, Math.min(limit, known.length))
    storage.set(config.storageKeys.dailyDictation, {
      date: date,
      wordIds: words.map(function (word) { return word.id })
    })
  }
  return { date: date, words: words, knownCount: known.length }
}

/* ---------------- 导入 ---------------- */

/**
 * 导入词表（本地模式写入覆盖表；服务端模式上传文件由后端解析）
 * rows: [{ word, phonetic, pos, meaning, example, exampleCn, collocation, mnemonic }]
 */
function importWords(payload) {
  const moduleId = payload.moduleId
  const lessonIndex = Number(payload.lessonIndex || 1)
  const rows = (payload.rows || []).filter(function (r) { return r && r.word && r.meaning })
  if (!rows.length) return Promise.reject(new Error('没有有效词条'))

  if (isMock()) {
    const lessonId = moduleId + '_L' + lessonIndex
    const all = storage.get(config.storageKeys.wordOverride, {}) || {}
    all[lessonId] = rows.map(function (r, i) {
      return Object.assign({}, r, { id: lessonId + '_w' + (i + 1), indexInLesson: i + 1 })
    })
    storage.set(config.storageKeys.wordOverride, all)
    seed.clearCache(lessonId)
    return delay(120).then(function () {
      return { imported: rows.length, lessonId: lessonId, pending: false }
    })
  }
  return request.request({
    url: '/admin/import', method: 'POST',
    data: { moduleId: moduleId, lessonIndex: lessonIndex, rows: rows }
  })
}

/* ---------------- 离线队列重放 ---------------- */

function flushQueue() {
  const queue = offline.list()
  if (!queue.length) return Promise.resolve(0)
  const tasks = queue.map(function (item) {
    const run = function () {
      if (item.type === 'quiz') return submitQuiz(item.payload, true)
      if (item.type === 'vocab') return submitVocabTest(item.payload, true)
      return Promise.resolve(null)
    }
    return run().then(function (res) {
      // 队列重放成功后写入最终 record（真实后端会返回服务端 recordId）
      if (res && res.recordId) saveLocalResult(res.recordId, res)
      offline.remove(item.id)
      return true
    }).catch(function () {
      offline.markAttempt(item.id)
      return false
    })
  })
  return Promise.all(tasks).then(function () { return offline.size() })
}

function retryQueued(id) {
  const item = offline.list().filter(function (i) { return i.id === id })[0]
  if (!item) return Promise.resolve(0)
  return flushQueue()
}

module.exports = {
  login: login,
  getProfile: getProfile,
  updateProfile: updateProfile,
  getModules: getModules,
  getLessons: getLessons,
  getLessonWords: getLessonWords,
  saveWordStatus: saveWordStatus,
  saveStudyRecord: saveStudyRecord,
  generateQuiz: generateQuiz,
  submitQuiz: submitQuiz,
  getTestRecords: getTestRecords,
  getResult: getResult,
  getVocabQuestions: getVocabQuestions,
  submitVocabTest: submitVocabTest,
  getVocabRecords: getVocabRecords,
  getHomeSummary: getHomeSummary,
  saveDictationResult: saveDictationResult,
  getWeeklyReportSetting: getWeeklyReportSetting,
  setWeeklyReportEnabled: setWeeklyReportEnabled,
  getWeeklyReport: getWeeklyReport,
  recordWrongWords: recordWrongWords,
  getWrongBook: getWrongBook,
  removeWrongWord: removeWrongWord,
  clearWrongBook: clearWrongBook,
  getKnownWords: getKnownWords,
  getLearnedWords: getLearnedWords,
  checkSentence: checkSentence,
  getDailyDictation: getDailyDictation,
  importWords: importWords,
  flushQueue: flushQueue,
  retryQueued: retryQueued,
  getPendingCount: offline.size
}
