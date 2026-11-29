const api = require('../../services/api')
const util = require('../../utils/util')

const app = getApp()

function decodePageParam(value) {
  const text = String(value || '')
  try {
    return decodeURIComponent(text)
  } catch (e) {
    return text
  }
}

Page({
  data: {
    moduleId: '',
    moduleName: '',
    loading: true,
    lessons: [],
    doneCount: 0
  },

  onLoad: function (options) {
    const moduleName = decodePageParam(options.moduleName)
    this.setData({
      moduleId: options.moduleId || '',
      moduleName: moduleName
    })
    wx.setNavigationBarTitle({ title: moduleName || '课节列表' })
    this.load()
  },

  onPullDownRefresh: function () {
    const self = this
    this.load(function () { wx.stopPullDownRefresh() })
  },

  load: function (done) {
    const self = this
    if (!this.data.moduleId) {
      this.setData({ loading: false })
      return
    }
    app.ensureLogin().then(function () {
      return api.getLessons(self.data.moduleId)
    }).then(function (list) {
      self.setData({
        loading: false,
        lessons: list,
        doneCount: list.filter(function (l) { return l.passed }).length
      })
    }).catch(function () {
      self.setData({ loading: false })
      util.toast('加载失败')
    }).then(function () { if (done) done() })
  },

  openWords: function (e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: '/pages/words/words?lessonId=' + id + '&moduleId=' + this.data.moduleId
    })
  },

  startQuiz: function (e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: '/pages/quiz/quiz?lessonId=' + id + '&moduleId=' + this.data.moduleId
    })
  }
})
