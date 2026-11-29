/**
 * 网络请求封装
 * - 自动携带 token
 * - 超时 / 重试
 */
const config = require('../config/index')

function getToken() {
  try {
    const app = getApp()
    return (app && app.globalData && app.globalData.token) || ''
  } catch (e) {
    return ''
  }
}

/**
 * @param {Object} opt { url, method, data, header, retry, timeout }
 * @returns {Promise<any>}
 */
function request(opt) {
  const retry = opt.retry === undefined ? 1 : opt.retry
  return new Promise(function (resolve, reject) {
    const doRequest = function (left) {
      wx.request({
        url: /^https?:\/\//i.test(opt.url) ? opt.url : config.baseUrl.replace(/\/$/, '') + opt.url,
        method: opt.method || 'GET',
        data: opt.data || {},
        timeout: opt.timeout || config.requestTimeout,
        header: Object.assign({
          'content-type': 'application/json',
          'Authorization': 'Bearer ' + getToken()
        }, opt.header || {}),
        success: function (res) {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            const body = res.data
            if (body && body.code !== undefined && body.code !== 0) {
              return reject({ errMsg: body.message || 'biz error', code: body.code })
            }
            resolve(body && body.data !== undefined ? body.data : body)
          } else {
            const err = { errMsg: 'HTTP ' + res.statusCode, statusCode: res.statusCode, offline: res.statusCode >= 500 || res.statusCode === 408 || res.statusCode === 429 }
            if (left > 0 && res.statusCode >= 500) return doRequest(left - 1)
            reject(err)
          }
        },
        fail: function (err) {
          const e = Object.assign({ offline: true }, err || {})
          if (left > 0) return doRequest(left - 1)
          reject(e)
        }
      })
    }
    doRequest(retry)
  })
}

function uploadFile(opt) {
  return new Promise(function (resolve, reject) {
    wx.uploadFile({
      url: config.baseUrl.replace(/\/$/, '') + opt.url,
      filePath: opt.filePath,
      name: opt.name || 'file',
      formData: opt.formData || {},
      header: { Authorization: 'Bearer ' + getToken() },
      success: function (res) {
        let data = res.data
        try { data = JSON.parse(res.data) } catch (e) {}
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(data)
        else reject({ errMsg: 'HTTP ' + res.statusCode, offline: true })
      },
      fail: function (err) { reject(Object.assign({ offline: true }, err || {})) }
    })
  })
}

module.exports = { request: request, uploadFile: uploadFile }
