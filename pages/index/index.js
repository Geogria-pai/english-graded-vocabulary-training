const api = require('../../services/api')
const util = require('../../utils/util')

const app = getApp()

Page({
  data: {
    loading: true,
    user: null,
    summary: null,
    nextLesson: null,
    openidTail: '',
    pendingCount: 0,
    todayGoal: 50,
    todayPercent: 0,
    todayText: '',
    libraries: [],
    weeklyReportEnabled: false,
    weeklyReportSubscribed: false
  },

  onLoad: function () {
    this.setData({ todayGoal: app.globalData.config.study.dailyGoal })
  },

  onShow: function () {
    this.loadWeeklyReportSetting()
    this.refresh()
  },

  loadWeeklyReportSetting: function () {
    const setting = api.getWeeklyReportSetting()
    this.setData({
      weeklyReportEnabled: setting.enabled,
      weeklyReportSubscribed: setting.subscribed
    })
  },

  onPullDownRefresh: function () {
    this.refresh(function () { wx.stopPullDownRefresh() })
  },

  refresh: function (done) {
    const self = this
    app.ensureLogin().then(function () {
      return Promise.all([api.getHomeSummary(), api.getModules()])
    }).then(function (result) {
      const data = result[0]
      const modules = result[1] || []
      const s = data.summary || {}
      const goal = self.data.todayGoal || 50
      const words = s.todayWords || 0
      self.setData({
        loading: false,
        user: data.user,
        summary: s,
        nextLesson: data.nextLesson,
        openidTail: String(app.globalData.openid || '').slice(-6),
        pendingCount: data.pendingCount || 0,
        todayPercent: Math.min(100, Math.round(words * 100 / goal)),
        todayText: words + ' / ' + goal + ' 词',
        libraries: modules.map(function (item) {
          return Object.assign({}, item, {
            progressText: item.progress.lessonDone + '/' + item.progress.lessonTotal + ' 课',
            lessonText: item.lessonCount + ' 节 · 每节 ' + item.wordsPerLesson + ' 词'
          })
        })
      })
    }).catch(function (err) {
      self.setData({ loading: false })
      util.toast((err && err.errMsg) || '加载失败')
    }).then(function () {
      if (done) done()
    })
  },

  goModules: function () {
    wx.switchTab({ url: '/pages/modules/modules' })
  },

  openLibrary: function (e) {
    const id = e.currentTarget.dataset.id
    const name = e.currentTarget.dataset.name || '课节列表'
    wx.navigateTo({
      url: '/pages/lessons/lessons?moduleId=' + id + '&moduleName=' + encodeURIComponent(name)
    })
  },

  goLesson: function () {
    const l = this.data.nextLesson
    if (!l) return util.toast('暂无课节')
    wx.navigateTo({ url: '/pages/words/words?lessonId=' + l.id + '&moduleId=' + l.moduleId })
  },

  goVocabTest: function () {
    wx.navigateTo({ url: '/pages/vocab-test/vocab-test' })
  },

  goWrongBook: function () {
    wx.navigateTo({ url: '/pages/wrong-book/wrong-book' })
  },

  goDailyDictation: function () {
    wx.navigateTo({ url: '/pages/daily-dictation/daily-dictation' })
  },

  goSentenceBuilder: function () {
    wx.navigateTo({ url: '/pages/sentence-builder/sentence-builder' })
  },

  viewWeeklyReport: function () {
    wx.navigateTo({ url: '/pages/weekly-report/weekly-report' })
  },

  toggleWeeklyReport: function (e) {
    const self = this
    const enabled = !!e.detail.value
    if (!enabled) {
      api.setWeeklyReportEnabled(false, false).then(function () {
        self.setData({ weeklyReportEnabled: false, weeklyReportSubscribed: false })
      })
      return
    }

    const templateId = app.globalData.config.weeklyReport.templateId
    if (!templateId || !wx.requestSubscribeMessage) {
      api.setWeeklyReportEnabled(true, false).then(function () {
        self.setData({ weeklyReportEnabled: true, weeklyReportSubscribed: false })
        wx.showModal({
          title: '周报已开启',
          content: '学习报告会正常生成。管理员配置微信订阅消息模板后，即可在每周一上午10点收到服务通知。',
          showCancel: false
        })
      })
      return
    }

    wx.requestSubscribeMessage({
      tmplIds: [templateId],
      success: function (res) {
        const accepted = res[templateId] === 'accept'
        api.setWeeklyReportEnabled(accepted, accepted).then(function () {
          self.setData({ weeklyReportEnabled: accepted, weeklyReportSubscribed: accepted })
          if (!accepted) wx.showToast({ title: '需要授权才能推送周报', icon: 'none' })
        })
      },
      fail: function () {
        self.setData({ weeklyReportEnabled: false, weeklyReportSubscribed: false })
        wx.showToast({ title: '订阅授权未完成', icon: 'none' })
      }
    })
  },

  goImport: function () {
    wx.navigateTo({ url: '/pages/import/import' })
  },

  retryPending: function () {
    const self = this
    app.flushQueue().then(function (left) {
      self.setData({ pendingCount: left })
      util.toast(left ? '仍有 ' + left + ' 条待同步' : '已全部同步', left ? 'none' : 'success')
    })
  }
})
