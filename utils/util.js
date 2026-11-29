/** 通用工具函数 */

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

/** yyyy-MM-dd */
function formatDate(date) {
  const d = date ? new Date(date) : new Date()
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

/** MM-dd */
function formatShortDate(str) {
  const p = String(str).split('-')
  return p.length >= 3 ? p[1] + '-' + p[2] : String(str)
}

/** yyyy-MM-dd HH:mm */
function formatDateTime(ts) {
  const d = new Date(ts)
  return formatDate(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

function today() {
  return formatDate()
}

function now() {
  return Date.now()
}

/** 天差（a - b），单位天 */
function diffDays(a, b) {
  const d1 = new Date(a + 'T00:00:00')
  const d2 = new Date(b + 'T00:00:00')
  return Math.round((d1 - d2) / 86400000)
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return formatDate(d)
}

/** 生成某月的日历网格（周日起，前后补空） */
function monthGrid(year, month) {
  const first = new Date(year, month - 1, 1)
  const start = first.getDay()
  const days = new Date(year, month, 0).getDate()
  const list = []
  for (let i = 0; i < start; i++) list.push({ empty: true, key: 'e' + i })
  for (let d = 1; d <= days; d++) {
    list.push({ empty: false, key: 'd' + d, day: d, date: year + '-' + pad(month) + '-' + pad(d) })
  }
  return list
}

function shuffle(arr) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = a[i]
    a[i] = a[j]
    a[j] = t
  }
  return a
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

/** 从数组中随机取 n 个不重复元素 */
function sample(arr, n) {
  return shuffle(arr).slice(0, Math.min(n, arr.length))
}

function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms)
  })
}

function uuid(prefix) {
  const t = Date.now().toString(36)
  const r = Math.random().toString(36).slice(2, 8)
  return (prefix || 'id') + '_' + t + r
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
}

/** 秒 -> mm:ss */
function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec))
  return pad(Math.floor(s / 60)) + ':' + pad(s % 60)
}

function wxLogin() {
  return new Promise(function (resolve, reject) {
    wx.login({
      timeout: 8000,
      success: resolve,
      fail: reject
    })
  })
}

function promisify(fnName, options) {
  return new Promise(function (resolve, reject) {
    const fn = wx[fnName]
    if (!fn) return reject(new Error('no api: ' + fnName))
    fn(Object.assign({}, options, {
      success: function (res) { resolve(res) },
      fail: function (err) { reject(err) }
    }))
  })
}

/** 简易 toast */
function toast(title, icon) {
  wx.showToast({ title: title, icon: icon || 'none', duration: 1600 })
}

module.exports = {
  pad: pad,
  formatDate: formatDate,
  formatShortDate: formatShortDate,
  formatDateTime: formatDateTime,
  today: today,
  now: now,
  diffDays: diffDays,
  addDays: addDays,
  monthGrid: monthGrid,
  shuffle: shuffle,
  randomInt: randomInt,
  sample: sample,
  sleep: sleep,
  uuid: uuid,
  clamp: clamp,
  formatDuration: formatDuration,
  wxLogin: wxLogin,
  promisify: promisify,
  toast: toast
}
