const api = require('../../services/api')
const util = require('../../utils/util')
const speech = require('../../utils/speech')

const app = getApp()

Page({
  data: {
    lessonId: '',
    moduleId: '',
    lesson: null,
    words: [],
    index: 0,
    total: 0,
    current: {},
    statusMap: {},
    mode: 'learn',
    spellMode: 'online',
    markedCount: 0,
    currentStatus: '',
    percent: 0,
    autoPlay: true,
    audioPlaying: false,
    spellInput: '',
    spellBoxes: [],
    spellLength: 0,
    spellState: '',
    spellMessage: '',
    spellFocus: false,
    paperIntervalSec: 8,
    paperRunning: false,
    paperPaused: false,
    paperFinished: false,
    paperIndex: 0,
    paperPhase: 'ready',
    paperCountdown: 0,
    showPaperAnswers: false
  },

  startAt: 0,

  onLoad: function (options) {
    const self = this
    const isCet = /^m_cet4_basic(?:_|$)|^m_cet_high_frequency(?:_|$)/.test(options.moduleId || options.lessonId || '')
    const isCet6 = /^m_cet6_basic(?:_|$)/.test(options.moduleId || options.lessonId || '')
    const speechForLesson = isCet6 ? require('../../utils/cet6-speech') : (isCet ? require('../../utils/cet-speech') : speech)
    this.player = speechForLesson.createSpeechPlayer(function (playing, detail) {
      self.setData({ audioPlaying: playing })
      if (!playing && detail && detail.error && self.paperAwaitingAudio) {
        self.paperAwaitingAudio = false
        self.setData({ paperRunning: false, paperPaused: true, paperPhase: 'paused' })
        return
      }
      if (!playing && self.paperAwaitingAudio && self.data.mode === 'spell' &&
        self.data.spellMode === 'paper' && self.data.paperRunning) {
        self.paperAwaitingAudio = false
        self.startPaperGap()
      }
    })
    this.setData({
      lessonId: options.lessonId || '',
      moduleId: options.moduleId || ''
    })
    this.startAt = util.now()
    this.load()
  },

  onUnload: function () {
    this.paperAwaitingAudio = false
    this.clearTimers()
    if (this.player) this.player.destroy()
    this.saveRecord()
  },

  onHide: function () {
    this.paperAwaitingAudio = false
    this.clearTimers()
    if (this.player) this.player.stop()
    if (this.data.paperRunning) {
      this.setData({
        paperRunning: false,
        paperPaused: true,
        paperPhase: 'paused',
        paperCountdown: 0
      })
    }
    this.saveRecord()
  },

  clearTimers: function () {
    if (this.audioTimer) clearTimeout(this.audioTimer)
    if (this.spellTimer) clearTimeout(this.spellTimer)
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.audioTimer = null
    this.spellTimer = null
    this.paperTimer = null
  },

  load: function () {
    const self = this
    if (!this.data.lessonId) return
    app.ensureLogin().then(function () {
      return api.getLessonWords(self.data.lessonId)
    }).then(function (res) {
      const words = res.words || []
      const lesson = res.lesson || {}
      wx.setNavigationBarTitle({ title: lesson.title || '课节单词' })
      self.setData({
        lesson: lesson,
        words: words,
        statusMap: res.statusMap || {},
        total: words.length,
        index: 0,
        current: words[0] || {},
        percent: words.length ? Math.round(100 / words.length) : 0
      }, function () {
        self.syncStatus()
        self.prepareSpelling()
        self.scheduleAutoPlay()
      })
    }).catch(function () {
      util.toast('加载失败')
    })
  },

  syncStatus: function () {
    const cur = this.data.current || {}
    const st = this.data.statusMap[cur.id] || ''
    const marked = Object.keys(this.data.statusMap).length
    this.setData({
      currentStatus: st,
      markedCount: marked,
      percent: Math.min(100, Math.round((this.data.index + 1) * 100 / (this.data.total || 1)))
    })
  },

  setCurrent: function (index, mode) {
    if (index < 0 || index >= this.data.total) return
    const self = this
    this.clearTimers()
    if (this.player) this.player.stop()
    this.setData({
      index: index,
      current: this.data.words[index] || {},
      mode: mode || this.data.mode
    }, function () {
      self.syncStatus()
      self.prepareSpelling()
      self.scheduleAutoPlay()
    })
  },

  onSwiperChange: function (e) {
    this.setCurrent(e.detail.current, 'learn')
  },

  prev: function () {
    if (this.data.index <= 0) return util.toast('已经是第一个单词')
    this.setCurrent(this.data.index - 1)
  },

  next: function () {
    if (this.data.index >= this.data.total - 1) return util.toast('已是本课最后一词')
    this.setCurrent(this.data.index + 1)
  },

  switchMode: function (e) {
    const mode = e.currentTarget.dataset.mode
    this.clearTimers()
    this.paperAwaitingAudio = false
    if (this.player) this.player.stop()
    const self = this
    if (this.data.mode === 'spell' && this.data.spellMode === 'paper') this.resetPaperSpelling()
    this.setData({ mode: mode }, function () {
      self.prepareSpelling()
      self.scheduleAutoPlay()
    })
  },

  switchSpellMode: function (e) {
    const spellMode = e.currentTarget.dataset.mode
    if (spellMode !== 'online' && spellMode !== 'paper') return
    this.clearTimers()
    if (this.player) this.player.stop()
    this.paperAwaitingAudio = false
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperTimer = null
    const self = this
    this.setData({
      spellMode: spellMode,
      paperRunning: false,
      paperPaused: false,
      paperFinished: false,
      paperIndex: 0,
      paperPhase: 'ready',
      paperCountdown: 0,
      showPaperAnswers: false
    }, function () {
      if (spellMode === 'online') {
        self.prepareSpelling()
        self.scheduleAutoPlay()
      }
    })
  },

  jump: function (e) {
    this.setCurrent(Number(e.currentTarget.dataset.index), 'learn')
  },

  toggleAutoPlay: function () {
    const next = !this.data.autoPlay
    this.setData({ autoPlay: next })
    if (next) this.scheduleAutoPlay()
    else {
      if (this.audioTimer) clearTimeout(this.audioTimer)
      this.audioTimer = null
      if (this.player) this.player.stop()
    }
  },

  scheduleAutoPlay: function () {
    const self = this
    if (this.audioTimer) clearTimeout(this.audioTimer)
    if (!this.data.autoPlay || !this.data.current.word || this.data.mode === 'list' ||
      (this.data.mode === 'spell' && this.data.spellMode === 'paper')) return
    this.audioTimer = setTimeout(function () { self.playCurrent() }, 350)
  },

  playCurrent: function () {
    const cur = this.data.current || {}
    if (!cur.word || !this.player) return
    this.player.play([cur.word, cur.example])
  },

  playWord: function () {
    const cur = this.data.current || {}
    if (cur.word && this.player) this.player.play(cur.word)
  },

  playExample: function () {
    const cur = this.data.current || {}
    if (cur.example && this.player) this.player.play(cur.example)
  },

  onPaperIntervalChange: function (e) {
    this.setData({ paperIntervalSec: Number(e.detail.value) || 8 })
  },

  startPaperSpelling: function () {
    if (!this.data.words.length || !this.player) return
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperAwaitingAudio = false
    this.setData({
      paperRunning: true,
      paperPaused: false,
      paperFinished: false,
      paperIndex: 0,
      paperPhase: 'playing',
      paperCountdown: 0,
      showPaperAnswers: false
    }, this.playPaperWord.bind(this))
  },

  playPaperWord: function () {
    const word = this.data.words[this.data.paperIndex]
    if (!word || !this.data.paperRunning || !this.player) return
    this.paperAwaitingAudio = true
    this.setData({ paperPhase: 'playing', paperCountdown: 0 })
    this.player.play([word.word, word.word])
  },

  startPaperGap: function () {
    const self = this
    if (!this.data.paperRunning) return
    if (this.data.paperIndex >= this.data.total - 1) {
      this.finishPaperSpelling()
      return
    }
    let left = this.data.paperIntervalSec
    this.setData({ paperPhase: 'waiting', paperCountdown: left })
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperTimer = setInterval(function () {
      if (!self.data.paperRunning) return
      left -= 1
      if (left <= 0) {
        clearInterval(self.paperTimer)
        self.paperTimer = null
        self.setData({ paperIndex: self.data.paperIndex + 1 }, function () {
          self.playPaperWord()
        })
      } else {
        self.setData({ paperCountdown: left })
      }
    }, 1000)
  },

  pausePaperSpelling: function () {
    if (!this.data.paperRunning) return
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperTimer = null
    this.paperAwaitingAudio = false
    if (this.player) this.player.stop()
    this.setData({
      paperRunning: false,
      paperPaused: true,
      paperPhase: 'paused',
      paperCountdown: 0
    })
  },

  resumePaperSpelling: function () {
    if (!this.data.paperPaused) return
    this.setData({ paperRunning: true, paperPaused: false }, this.playPaperWord.bind(this))
  },

  finishPaperSpelling: function () {
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperTimer = null
    this.paperAwaitingAudio = false
    this.setData({
      paperRunning: false,
      paperPaused: false,
      paperFinished: true,
      paperPhase: 'done',
      paperCountdown: 0
    })
  },

  resetPaperSpelling: function () {
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperTimer = null
    this.paperAwaitingAudio = false
    if (this.player) this.player.stop()
    this.setData({
      paperRunning: false,
      paperPaused: false,
      paperFinished: false,
      paperIndex: 0,
      paperPhase: 'ready',
      paperCountdown: 0,
      showPaperAnswers: false
    })
  },

  restartPaperSpelling: function () {
    this.startPaperSpelling()
  },

  togglePaperAnswers: function () {
    this.setData({ showPaperAnswers: !this.data.showPaperAnswers })
  },

  prepareSpelling: function () {
    const answer = String((this.data.current || {}).word || '').toLowerCase().replace(/[^a-z]/g, '')
    const boxes = answer.split('').map(function (_, index) {
      return { index: index, value: '' }
    })
    this.setData({
      spellInput: '',
      spellBoxes: boxes,
      spellLength: answer.length,
      spellState: '',
      spellMessage: '',
      spellFocus: this.data.mode === 'spell'
    })
  },

  focusSpelling: function () {
    this.setData({ spellFocus: true })
  },

  onSpellInput: function (e) {
    if (this.data.spellState === 'correct') return
    const answer = String((this.data.current || {}).word || '').toLowerCase().replace(/[^a-z]/g, '')
    const value = String(e.detail.value || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, answer.length)
    const boxes = answer.split('').map(function (_, index) {
      return { index: index, value: value.charAt(index) || '' }
    })
    let state = ''
    let message = ''
    if (value.length === answer.length) {
      state = value === answer ? 'correct' : 'wrong'
      message = state === 'correct' ? '拼写正确，做得很好！' : '还差一点，再检查一下字母'
    }
    this.setData({
      spellInput: value,
      spellBoxes: boxes,
      spellState: state,
      spellMessage: message
    })
    if (state === 'correct') {
      this.markKnown()
      const self = this
      this.spellTimer = setTimeout(function () {
        if (self.data.index < self.data.total - 1) self.setCurrent(self.data.index + 1, 'spell')
        else util.toast('本课拼写完成', 'success')
      }, 900)
    }
  },

  retrySpelling: function () {
    this.prepareSpelling()
  },

  revealSpelling: function () {
    const answer = String((this.data.current || {}).word || '').toLowerCase().replace(/[^a-z]/g, '')
    const boxes = answer.split('').map(function (letter, index) {
      return { index: index, value: letter }
    })
    this.setData({
      spellInput: answer,
      spellBoxes: boxes,
      spellState: 'revealed',
      spellMessage: '答案已显示，再读一遍加深记忆',
      spellFocus: false
    })
    this.playWord()
  },

  markKnown: function () {
    const cur = this.data.current || {}
    if (!cur.id) return
    const map = Object.assign({}, this.data.statusMap)
    map[cur.id] = 'known'
    this.setData({ statusMap: map }, this.syncStatus.bind(this))
    api.saveWordStatus(this.data.lessonId, map)
  },

  mark: function (e) {
    const status = e.currentTarget.dataset.status
    const cur = this.data.current || {}
    if (!cur.id) return
    const map = Object.assign({}, this.data.statusMap)
    map[cur.id] = status
    this.setData({ statusMap: map }, this.syncStatus.bind(this))
    api.saveWordStatus(this.data.lessonId, map)
    if (this.data.index < this.data.total - 1) this.setCurrent(this.data.index + 1, 'learn')
    else util.toast('本课单词已浏览完，去测试吧')
  },

  saveRecord: function () {
    if (!this.data.lessonId || !this.data.total) return
    api.saveStudyRecord({
      lessonId: this.data.lessonId,
      moduleId: this.data.moduleId,
      wordsViewed: Math.max(
        this.data.markedCount,
        this.data.index + 1,
        (this.data.paperRunning || this.data.paperPaused || this.data.paperFinished) ? this.data.paperIndex + 1 : 0
      ),
      totalWords: this.data.total,
      duration: Math.round((util.now() - this.startAt) / 1000)
    })
    this.startAt = util.now()
  },

  startQuiz: function () {
    if (this.data.paperRunning || this.data.paperPaused) this.resetPaperSpelling()
    this.saveRecord()
    wx.navigateTo({
      url: '/pages/quiz/quiz?lessonId=' + this.data.lessonId + '&moduleId=' + this.data.moduleId
    })
  }
})
