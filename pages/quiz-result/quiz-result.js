const api = require('../../services/api')
const util = require('../../utils/util')

const app = getApp()

Page({
  data: {
    recordId: '',
    lessonId: '',
    moduleId: '',
    result: null,
    nextLessonId: '',
    hasNext: false
  },

  onLoad: function (options) {
    const lessonId = options.lessonId || ''
    const moduleId = options.moduleId || ''
    const m = /^(.*)_L(\d+)$/.exec(lessonId)
    let nextLessonId = ''
    if (m) nextLessonId = m[1] + '_L' + (Number(m[2]) + 1)
    this.setData({
      recordId: options.recordId || '',
      lessonId: lessonId,
      moduleId: moduleId,
      nextLessonId: nextLessonId,
      hasNext: !!nextLessonId
    })
    this.load()
  },

  load: function () {
    const self = this
    api.getResult(this.data.recordId).then(function (res) {
      if (!res) {
        util.toast('成绩不存在')
        return
      }
      self.setData({ result: res })
    }).catch(function () {
      util.toast('加载成绩失败')
    })
  },

  retrySync: function () {
    const self = this
    app.flushQueue().then(function (left) {
      if (left === 0) {
        util.toast('已同步成功', 'success')
        self.load()
      } else {
        util.toast('仍无法联网，已保留本地暂存')
      }
    })
  },

  retest: function () {
    wx.redirectTo({
      url: '/pages/quiz/quiz?lessonId=' + this.data.lessonId + '&moduleId=' + this.data.moduleId
    })
  },

  goNextLesson: function () {
    wx.redirectTo({
      url: '/pages/words/words?lessonId=' + this.data.nextLessonId + '&moduleId=' + this.data.moduleId
    })
  },

  backToLessons: function () {
    wx.redirectTo({ url: '/pages/lessons/lessons?moduleId=' + this.data.moduleId })
  },

  goHome: function () {
    wx.switchTab({ url: '/pages/index/index' })
  }
})
