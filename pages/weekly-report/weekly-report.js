const api = require('../../services/api')
const util = require('../../utils/util')

function suggestion(report) {
  if (!report.activeDays) return '本周先完成1节课，并把认识的单词加入每日听写。'
  if (report.activeDays < 3) return '建议本周至少学习3天，让记忆间隔更均匀。'
  if (report.dictationTotal && report.dictationAccuracy < 80) return '听写正确率还有提升空间，优先复习错题本里的单词。'
  if (report.wrongWords > 10) return '错题本里还有较多单词，建议每天复习5个。'
  return '上周状态不错，继续保持当前节奏并适当增加听写次数。'
}

Page({
  data: {
    report: {},
    rangeText: '',
    suggestion: ''
  },

  onShow: function () {
    const report = api.getWeeklyReport()
    this.setData({
      report: report,
      rangeText: util.formatShortDate(report.startDate) + ' 至 ' + util.formatShortDate(report.endDate),
      suggestion: suggestion(report)
    })
  },

  goWrongBook: function () {
    wx.navigateTo({ url: '/pages/wrong-book/wrong-book' })
  },

  goDictation: function () {
    wx.navigateTo({ url: '/pages/daily-dictation/daily-dictation' })
  }
})
