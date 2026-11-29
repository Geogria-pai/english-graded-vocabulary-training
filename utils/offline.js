/**
 * 离线提交队列（弱网交卷本地暂存 + 重试）
 * 仅负责队列读写，具体重放逻辑在 services/api.js 的 flushQueue 中
 */
const config = require('../config/index')
const storage = require('./storage')
const util = require('./util')

const KEY = config.storageKeys.offline

function list() {
  return storage.get(KEY, []) || []
}

function save(list) {
  storage.set(KEY, list)
  return list
}

/** 入队 */
function enqueue(type, payload, summary) {
  const queue = list()
  const item = {
    id: util.uuid('q'),
    type: type,
    payload: payload,
    summary: summary || '',
    createdAt: util.now(),
    attempts: 0
  }
  queue.push(item)
  save(queue)
  return item
}

function remove(id) {
  save(list().filter(function (i) { return i.id !== id }))
}

function markAttempt(id) {
  const queue = list()
  queue.forEach(function (i) {
    if (i.id === id) {
      i.attempts = (i.attempts || 0) + 1
      i.lastAttemptAt = util.now()
    }
  })
  save(queue)
}

function clear() {
  save([])
}

function size() {
  return list().length
}

module.exports = {
  list: list,
  enqueue: enqueue,
  remove: remove,
  markAttempt: markAttempt,
  clear: clear,
  size: size
}
