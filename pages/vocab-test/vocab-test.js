const api = require('../../services/api')
const util = require('../../utils/util')

const app = getApp()

Page({
  data: {
    stage: 'intro',
    count: 25,
    loading: false,
    questions: [],
    index: 0,
    total: 0,
    current: null,
    percent: 0,
    submitting: false,
    answerLocked: false,
    selectedKey: '',
    feedbackType: '',
    feedbackMessage: ''
  },

  answers: [],
  startAt: 0,

  onLoad: function () {
    this.setData({ count: app.globalData.config.vocab.defaultCount })
  },

  onHide: function () {
    this._hidden = true
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer)
    this.feedbackTimer = null
    if (this.audioTimer) clearTimeout(this.audioTimer)
    this.audioTimer = null
    if (this.player) this.player.stop()
  },

  onShow: function () {
    if (this._hidden && this.data.answerLocked && !this.data.submitting) this.next()
    this._hidden = false
  },

  onUnload: function () {
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer)
  },

  start: function () {
    const self = this
    this.setData({ loading: true })
    this.answers = []
    this.startAt = util.now()
    api.getVocabQuestions(this.data.count).then(function (questions) {
      if (!questions.length) {
        self.setData({ loading: false })
        util.toast('暂无测试题')
        return
      }
      self.setData({
        stage: 'testing',
        loading: false,
        questions: questions,
        total: questions.length,
        index: 0,
        current: questions[0],
        percent: Math.round(100 / questions.length),
        answerLocked: false,
        selectedKey: '',
        feedbackType: '',
        feedbackMessage: ''
      })
    }).catch(function (err) {
      self.setData({ loading: false })
      util.toast((err && err.errMsg) || '出题失败')
    })
  },

  pushAnswer: function (choice, correct) {
    const q = this.data.current
    this.answers.push({
      questionId: q.id,
      wordId: q.wordId,
      band: q.band,
      type: q.type,
      word: q.word,
      meaning: q.meaning,
      stem: q.stem,
      options: q.options,
      answer: q.answer,
      choice: choice,
      correct: correct
    })
  },

  choose: function (e) {
    if (this.data.submitting || this.data.answerLocked) return
    const key = e.currentTarget.dataset.key
    this.finishAnswer(key, key === this.data.current.answer, false)
  },

  /** 不认识：计为答错，避免猜测导致高估 */
  unknown: function () {
    if (this.data.submitting || this.data.answerLocked) return
    this.finishAnswer('', false, true)
  },

  finishAnswer: function (choice, correct, skipped) {
    const current = this.data.current || {}
    const right = (current.options || []).filter(function (item) {
      return item.key === current.answer
    })[0] || {}
    this.pushAnswer(choice, correct)
    const message = correct
      ? '回答正确！'
      : (skipped ? '已跳过，正确答案：' : '回答错误，正确答案：') + (right.key || '') + (right.text ? ' · ' + right.text : '')
    const self = this
    this.setData({
      answerLocked: true,
      selectedKey: choice,
      feedbackType: correct ? 'correct' : 'wrong',
      feedbackMessage: message
    })
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer)
    this.feedbackTimer = setTimeout(function () {
      self.feedbackTimer = null
      self.next()
    }, correct ? 900 : 1500)
  },

  next: function () {
    if (this.data.index >= this.data.total - 1) {
      this.submit()
      return
    }
    const i = this.data.index + 1
    this.setData({
      index: i,
      current: this.data.questions[i],
      percent: Math.round((i + 1) * 100 / this.data.total),
      answerLocked: false,
      selectedKey: '',
      feedbackType: '',
      feedbackMessage: ''
    })
  },

  submit: function () {
    if (this.data.submitting) return
    this.setData({ submitting: true })
    const payload = {
      answers: this.answers,
      duration: Math.round((util.now() - this.startAt) / 1000)
    }
    wx.showLoading({ title: '计算中', mask: true })
    api.submitVocabTest(payload).then(function (result) {
      wx.hideLoading()
      wx.redirectTo({ url: '/pages/vocab-result/vocab-result?recordId=' + result.recordId })
    }).catch(function () {
      wx.hideLoading()
      wx.showModal({ title: '提交失败', content: '已本地暂存，联网后可重试', showCancel: false })
    })
  },

  exit: function () {
    wx.navigateBack()
  }
})
