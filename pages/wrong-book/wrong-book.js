const api = require('../../services/api')
const speech = require('../../utils/speech')
const util = require('../../utils/util')

Page({
  data: {
    words: [],
    total: 0,
    playingKey: ''
  },

  onLoad: function () {
    const self = this
    this.player = speech.createSpeechPlayer(function (playing) {
      if (!playing) self.setData({ playingKey: '' })
    })
  },

  onShow: function () {
    this.load()
  },

  onHide: function () {
    if (this.player) this.player.stop()
  },

  onUnload: function () {
    if (this.player) this.player.destroy()
  },

  load: function () {
    const words = api.getWrongBook()
    this.setData({ words: words, total: words.length })
  },

  playWord: function (e) {
    const key = e.currentTarget.dataset.key
    const word = e.currentTarget.dataset.word
    if (!word || !this.player) return
    this.setData({ playingKey: key })
    this.player.play(word)
  },

  markMastered: function (e) {
    api.removeWrongWord(e.currentTarget.dataset.key)
    util.toast('已移出错题本', 'success')
    this.load()
  },

  clearAll: function () {
    const self = this
    wx.showModal({
      title: '清空错题本',
      content: '确定移除全部错词吗？',
      success: function (res) {
        if (!res.confirm) return
        api.clearWrongBook()
        self.load()
      }
    })
  },

  goDictation: function () {
    wx.navigateTo({ url: '/pages/daily-dictation/daily-dictation' })
  },

  goStudy: function () {
    wx.switchTab({ url: '/pages/modules/modules' })
  }
})
