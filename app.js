const config = require('./config/index')
const api = require('./services/api')
const util = require('./utils/util')

App({
  globalData: {
    openid: '',
    token: '',
    user: null,
    config: config,
    pendingCount: 0
  },

  onLaunch: function () {
    this.configureAudio()
    this._loginPromise = null
    this.ensureLogin()
    this.listenNetwork()
    this.refreshPending()
  },

  /** iOS 必须使用全局设置，实例上的 obeyMuteSwitch 在部分微信版本中不生效。 */
  configureAudio: function () {
    if (!wx.setInnerAudioOption) return
    wx.setInnerAudioOption({
      obeyMuteSwitch: false,
      speakerOn: true,
      mixWithOther: false
    })
  },

  onShow: function () {
    this.configureAudio()
    // 每次回到前台尝试重放离线队列
    this.flushQueue()
  },

  ensureLogin: function () {
    if (!this._loginPromise) {
      this._loginPromise = api.login().then(function (res) {
        this.globalData.openid = res.openid
        this.globalData.token = res.token
        this.globalData.user = res.user
        return res
      }.bind(this)).catch(function (err) {
        this._loginPromise = null
        throw err
      }.bind(this))
    }
    return this._loginPromise
  },

  listenNetwork: function () {
    const self = this
    if (wx.onNetworkStatusChange) {
      wx.onNetworkStatusChange(function (res) {
        if (res.isConnected) self.flushQueue()
      })
    }
  },

  flushQueue: function () {
    const self = this
    return api.flushQueue().then(function (left) {
      self.globalData.pendingCount = left
      if (left === 0 && wx.showTabBarRedDot) {
        try { wx.hideTabBarRedDot({ index: 0 }) } catch (e) {}
      }
      return left
    })
  },

  refreshPending: function () {
    this.globalData.pendingCount = api.getPendingCount()
  }
})
