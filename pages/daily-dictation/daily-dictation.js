const api = require('../../services/api')
const speech = require('../../utils/speech')

function normalize(value) {
  return String(value || '').toLowerCase().replace(/^\s+|\s+$/g, '').replace(/\s+/g, ' ')
}

Page({
  data: {
    loading: true,
    mode: '',
    words: [],
    knownCount: 0,
    total: 0,
    index: 0,
    current: {},
    input: '',
    checked: false,
    answerState: '',
    answerText: '',
    correctCount: 0,
    wrongCount: 0,
    finished: false,
    audioPlaying: false,
    intervalSec: 8,
    paperRunning: false,
    paperPaused: false,
    paperFinished: false,
    paperIndex: 0,
    paperPhase: 'ready',
    countdown: 0,
    showPaperAnswers: false
  },

  onLoad: function () {
    const self = this
    this.player = speech.createSpeechPlayer(function (playing, detail) {
      self.setData({ audioPlaying: playing })
      if (!playing && detail && detail.error && self.paperAwaitingAudio) {
        self.paperAwaitingAudio = false
        self.setData({ paperRunning: false, paperPaused: true, paperPhase: 'paused' })
        return
      }
      if (!playing && self.paperAwaitingAudio && self.data.mode === 'paper' && self.data.paperRunning) {
        self.paperAwaitingAudio = false
        self.startPaperGap()
      }
    })
    this.load()
  },

  onUnload: function () {
    if (this.timer) clearTimeout(this.timer)
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperAwaitingAudio = false
    if (this.player) this.player.destroy()
  },

  onHide: function () {
    if (this.timer) clearTimeout(this.timer)
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.timer = null
    this.paperTimer = null
    this.paperAwaitingAudio = false
    if (this.player) this.player.stop()
    if (this.data.paperRunning) {
      this.setData({ paperRunning: false, paperPaused: true, paperPhase: 'paused', countdown: 0 })
    }
  },

  load: function () {
    const result = api.getDailyDictation(20)
    const words = result.words || []
    this.setData({
      loading: false,
      words: words,
      knownCount: result.knownCount || 0,
      total: words.length,
      index: 0,
      current: words[0] || {},
      input: '',
      checked: false,
      answerState: '',
      answerText: '',
      correctCount: 0,
      wrongCount: 0,
      finished: false,
      mode: '',
      paperFinished: false,
      paperRunning: false,
      paperPaused: false,
      paperIndex: 0,
      paperPhase: 'ready',
      countdown: 0,
      showPaperAnswers: false
    })
  },

  selectMode: function (e) {
    const mode = e.currentTarget.dataset.mode
    const self = this
    if (mode !== 'online' && mode !== 'paper') return
    this.setData({ mode: mode }, function () {
      if (mode === 'online') self.scheduleAudio()
    })
  },

  backToMode: function () {
    if (this.timer) clearTimeout(this.timer)
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperAwaitingAudio = false
    if (this.player) this.player.stop()
    this.setData({
      mode: '',
      paperRunning: false,
      paperPaused: false,
      paperFinished: false,
      paperIndex: 0,
      paperPhase: 'ready',
      countdown: 0,
      showPaperAnswers: false
    })
  },

  scheduleAudio: function () {
    const self = this
    if (this.timer) clearTimeout(this.timer)
    if (!this.data.current.word) return
    this.timer = setTimeout(function () { self.playWord() }, 350)
  },

  playWord: function () {
    if (this.data.current.word && this.player) this.player.play(this.data.current.word)
  },

  onIntervalChange: function (e) {
    this.setData({ intervalSec: Number(e.detail.value) || 8 })
  },

  startPaper: function () {
    if (!this.data.words.length || !this.player) return
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperAwaitingAudio = false
    this.setData({
      paperRunning: true,
      paperPaused: false,
      paperFinished: false,
      paperIndex: 0,
      paperPhase: 'playing',
      countdown: 0,
      showPaperAnswers: false
    }, this.playPaperCurrent.bind(this))
  },

  playPaperCurrent: function () {
    const word = this.data.words[this.data.paperIndex]
    if (!word || !this.data.paperRunning) return
    this.paperAwaitingAudio = true
    this.setData({ paperPhase: 'playing', countdown: 0 })
    this.player.play([word.word, word.word])
  },

  startPaperGap: function () {
    const self = this
    if (!this.data.paperRunning) return
    if (this.data.paperIndex >= this.data.total - 1) {
      this.finishPaper()
      return
    }
    let left = this.data.intervalSec
    this.setData({ paperPhase: 'waiting', countdown: left })
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperTimer = setInterval(function () {
      if (!self.data.paperRunning) return
      left -= 1
      if (left <= 0) {
        clearInterval(self.paperTimer)
        self.paperTimer = null
        self.setData({ paperIndex: self.data.paperIndex + 1 }, function () {
          self.playPaperCurrent()
        })
      } else {
        self.setData({ countdown: left })
      }
    }, 1000)
  },

  pausePaper: function () {
    if (!this.data.paperRunning) return
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperTimer = null
    this.paperAwaitingAudio = false
    if (this.player) this.player.stop()
    this.setData({ paperRunning: false, paperPaused: true, paperPhase: 'paused', countdown: 0 })
  },

  resumePaper: function () {
    if (!this.data.paperPaused) return
    this.setData({ paperRunning: true, paperPaused: false }, this.playPaperCurrent.bind(this))
  },

  finishPaper: function () {
    if (this.paperTimer) clearInterval(this.paperTimer)
    this.paperTimer = null
    this.paperAwaitingAudio = false
    this.setData({
      paperRunning: false,
      paperPaused: false,
      paperFinished: true,
      paperPhase: 'done',
      countdown: 0
    })
  },

  restartPaper: function () {
    this.startPaper()
  },

  togglePaperAnswers: function () {
    this.setData({ showPaperAnswers: !this.data.showPaperAnswers })
  },

  onInput: function (e) {
    if (this.data.checked) return
    this.setData({ input: e.detail.value })
  },

  onConfirm: function () {
    if (this.data.checked) this.next()
    else this.checkAnswer()
  },

  checkAnswer: function () {
    if (this.data.checked) return
    const input = normalize(this.data.input)
    if (!input) {
      wx.showToast({ title: '请先输入单词', icon: 'none' })
      return
    }
    const current = this.data.current || {}
    const correct = input === normalize(current.word)
    if (!correct) {
      api.recordWrongWords([Object.assign({}, current, { wordId: current.id })], 'dictation')
    }
    this.setData({
      checked: true,
      answerState: correct ? 'correct' : 'wrong',
      answerText: correct ? '拼写正确！' : '正确答案：' + current.word,
      correctCount: this.data.correctCount + (correct ? 1 : 0),
      wrongCount: this.data.wrongCount + (correct ? 0 : 1)
    })
  },

  next: function () {
    if (!this.data.checked) return this.checkAnswer()
    if (this.data.index >= this.data.total - 1) {
      if (!this.resultSaved) {
        api.saveDictationResult({
          total: this.data.total,
          correctCount: this.data.correctCount,
          wrongCount: this.data.wrongCount,
          wordIds: this.data.words.map(function (word) { return word.id })
        })
        this.resultSaved = true
      }
      this.setData({ finished: true })
      return
    }
    const index = this.data.index + 1
    const self = this
    this.setData({
      index: index,
      current: this.data.words[index],
      input: '',
      checked: false,
      answerState: '',
      answerText: ''
    }, function () { self.scheduleAudio() })
  },

  restart: function () {
    const self = this
    this.resultSaved = false
    this.setData({
      index: 0,
      current: this.data.words[0] || {},
      input: '',
      checked: false,
      answerState: '',
      answerText: '',
      correctCount: 0,
      wrongCount: 0,
      finished: false
    }, function () { self.scheduleAudio() })
  },

  goWrongBook: function () {
    wx.redirectTo({ url: '/pages/wrong-book/wrong-book' })
  },

  goStudy: function () {
    wx.switchTab({ url: '/pages/modules/modules' })
  }
})
