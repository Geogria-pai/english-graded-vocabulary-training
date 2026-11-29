/** 本地存储封装（同步 API，带 JSON 序列化与容错） */

function get(key, def) {
  try {
    const v = wx.getStorageSync(key)
    if (v === '' || v === null || v === undefined) return def
    return v
  } catch (e) {
    return def
  }
}

function set(key, value) {
  try {
    wx.setStorageSync(key, value)
    return true
  } catch (e) {
    return false
  }
}

function remove(key) {
  try {
    wx.removeStorageSync(key)
  } catch (e) {}
}

module.exports = { get: get, set: set, remove: remove }
