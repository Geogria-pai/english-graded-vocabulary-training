const api = require('../../services/api')
const util = require('../../utils/util')

const app = getApp()

Page({
  data: {
    loading: true,
    modules: []
  },

  onShow: function () {
    this.load()
  },

  onPullDownRefresh: function () {
    const self = this
    this.load(function () { wx.stopPullDownRefresh() })
  },

  load: function (done) {
    const self = this
    app.ensureLogin().then(function () {
      return api.getModules()
    }).then(function (list) {
      self.setData({
        loading: false,
        modules: list.map(function (m) {
          return Object.assign({}, m, {
            progressText: m.progress.lessonDone + '/' + m.progress.lessonTotal + ' 课'
          })
        })
      })
    }).catch(function () {
      self.setData({ loading: false })
      util.toast('加载失败')
    }).then(function () { if (done) done() })
  },

  openLessons: function (e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: '/pages/lessons/lessons?moduleId=' + id })
  }
})
