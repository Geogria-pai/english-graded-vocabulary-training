const api = require('../../services/api')
const util = require('../../utils/util')
const speech = require('../../utils/speech')

const app = getApp()
const AUTO_NEXT_DELAY = 800

Page({
  data: {
    lessonId: '',
    moduleId: '',
    loading: true,
    questions: [],
    index: 0,
    total: 0,
    current: null,
    selected: '',
    locked: false,
    isCorrect: false,
    correctCount: 0,
    submitting: false,
    percent: 0,
    directionText: '',
    audioPlaying: false
  },

  answers: [],
  startAt: 0,

  onLoad: function (options) {
    this.answers = []
    const self = this
    this.player = speech.createSpeechPlayer(function (playing) {
      self.setData({ audioPlaying: playing })
    })
    this.setData({
      lessonId: options.lessonId || '',
      moduleId: options.moduleId || ''
    })
    this.startAt = util.now()
    this.load()
  },

  onHide: function () {
    this._hidden = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (this.audioTimer) clearTimeout(this.audioTimer)
    this.audioTimer = null
    if (this.player) this.player.stop()
  },

  onShow: function () {
    if (this._hidden && this.data.locked && !this.data.submitting) this.next()
    this._hidden = false
  },

  onUnload: function () {
    if (this.timer) clearTimeout(this.timer)
    if (this.audioTimer) clearTimeout(this.audioTimer)
    if (this.player) this.player.destroy()
  },

  load: function () {
    const self = this
    api.generateQuiz(this.data.lessonId, {}).then(function (res) {
      const qs = res.questions || []
      if (!qs.length) {
        self.setData({ loading: false })
        util.toast('该课节暂无题目')
        return
      }
      self.setData({
        loading: false,
        questions: qs,
        total: qs.length,
        index: 0,
        current: qs[0],
        percent: Math.round(100 / qs.length),
        directionText: qs[0].type === 'en2cn' ? '英译中' : (qs[0].type === 'audio2en' ? '听音选词' : '中译英')
      }, function () { self.scheduleQuestionAudio() })
    }).catch(function (err) {
      self.setData({ loading: false })
      util.toast((err && err.errMsg) || '出题失败')
    })
  },

  choose: function (e) {
    if (this.data.locked || this.data.submitting) return
    const key = e.currentTarget.dataset.key
    const q = this.data.current
    const correct = key === q.answer
    this.answers.push({
      questionId: q.id,
      wordId: q.wordId,
      lessonId: q.lessonId,
      moduleId: this.data.moduleId,
      type: q.type,
      word: q.word,
      meaning: q.meaning,
      phonetic: q.phonetic,
      pos: q.pos,
      example: q.example,
      exampleCn: q.exampleCn,
      band: q.band,
      stem: q.stem,
      options: q.options,
      answer: q.answer,
      choice: key,
      correct: correct
    })
    this.setData({
      selected: key,
      locked: true,
      isCorrect: correct,
      correctCount: this.data.correctCount + (correct ? 1 : 0)
    })

    const self = this
    this.timer = setTimeout(function () {
      self.next()
    }, AUTO_NEXT_DELAY)
  },

  next: function () {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.data.index >= this.data.total - 1) {
      this.submit()
      return
    }
    const i = this.data.index + 1
    const self = this
    this.setData({
      index: i,
      current: this.data.questions[i],
      selected: '',
      locked: false,
      isCorrect: false,
      percent: Math.round((i + 1) * 100 / this.data.total),
      directionText: this.data.questions[i].type === 'en2cn' ? '英译中' : (this.data.questions[i].type === 'audio2en' ? '听音选词' : '中译英')
    }, function () { self.scheduleQuestionAudio() })
  },

  scheduleQuestionAudio: function () {
    const self = this
    if (this.audioTimer) clearTimeout(this.audioTimer)
    if (!this.data.current || this.data.current.type === 'cn2en') return
    this.audioTimer = setTimeout(function () { self.playQuestion() }, 300)
  },

  playQuestion: function () {
    const q = this.data.current || {}
    if (q.word && this.player) this.player.play(q.word)
  },

  submit: function () {
    if (this.data.submitting) return
    this.setData({ submitting: true })
    const payload = {
      lessonId: this.data.lessonId,
      moduleId: this.data.moduleId,
      answers: this.answers,
      duration: Math.round((util.now() - this.startAt) / 1000)
    }
    wx.showLoading({ title: '交卷中', mask: true })
    api.submitQuiz(payload).then(function (result) {
      wx.hideLoading()
      wx.redirectTo({
        url: '/pages/quiz-result/quiz-result?recordId=' + result.recordId +
          '&lessonId=' + payload.lessonId + '&moduleId=' + payload.moduleId
      })
    }).catch(function (err) {
      wx.hideLoading()
      wx.showModal({
        title: '交卷失败',
        content: '已本地暂存成绩，可在首页点击「重试」重新提交',
        showCancel: false
      })
    })
  },

  exit: function () {
    const self = this
    if (this.answers.length) {
      wx.showModal({
        title: '退出测试',
        content: '当前进度将不会保存，确定退出吗？',
        success: function (res) {
          if (res.confirm) wx.navigateBack()
        }
      })
    } else {
      wx.navigateBack()
    }
  }
})
