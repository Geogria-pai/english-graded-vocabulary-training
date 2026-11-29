const api = require('../../services/api')
const util = require('../../utils/util')

const app = getApp()

Page({
  data: {
    recordId: '',
    result: null
  },

  onLoad: function (options) {
    this.setData({ recordId: options.recordId || '' })
    this.load()
  },

  load: function () {
    const self = this
    api.getResult(this.data.recordId).then(function (res) {
      if (!res) {
        util.toast('结果不存在')
        return
      }
      const stats = (res.bandStats || []).map(function (b) {
        return Object.assign({}, b, {
          ratePercent: Math.round((b.rate || 0) * 100),
          correctText: b.correct + '/' + b.total
        })
      })
      self.setData({
        result: Object.assign({}, res, { bandStats: stats })
      })
    }).catch(function () {
      util.toast('加载结果失败')
    })
  },

  retrySync: function () {
    const self = this
    app.flushQueue().then(function (left) {
      if (!left) {
        util.toast('已同步', 'success')
        self.load()
      } else {
        util.toast('仍无法联网')
      }
    })
  },

  openModule: function (e) {
    const id = e.currentTarget.dataset.id
    const name = e.currentTarget.dataset.name
    wx.navigateTo({ url: '/pages/lessons/lessons?moduleId=' + id + '&moduleName=' + name })
  },

  retest: function () {
    wx.redirectTo({ url: '/pages/vocab-test/vocab-test' })
  },

  goHome: function () {
    wx.switchTab({ url: '/pages/index/index' })
  }
})
