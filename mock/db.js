/**
 * 本地 Mock 数据库（storage 持久化）
 * 集合：users / studyRecords / testRecords / vocabTestRecords
 */
const config = require('../config/index')
const storage = require('../utils/storage')
const util = require('../utils/util')

const KEY = config.storageKeys.db

const EMPTY = {
  users: [],
  studyRecords: [],
  testRecords: [],
  vocabTestRecords: []
}

let state = null

function load() {
  if (state) return state
  state = Object.assign({}, EMPTY, storage.get(KEY, {}) || {})
  const hadLegacyCheckin = Object.prototype.hasOwnProperty.call(state, 'checkinRecords')
  if (hadLegacyCheckin) delete state.checkinRecords
  Object.keys(EMPTY).forEach(function (k) {
    if (!state[k]) state[k] = []
  })
  if (hadLegacyCheckin) storage.set(KEY, state)
  return state
}

function save() {
  storage.set(KEY, state)
}

function all(name) {
  return load()[name] || []
}

function insert(name, row) {
  const db = load()
  const item = Object.assign({ id: util.uuid(name.slice(0, 3)) }, row)
  if (item.createdAt === undefined) item.createdAt = util.now()
  db[name].push(item)
  save()
  return item
}

function update(name, id, patch) {
  const db = load()
  let hit = null
  db[name].forEach(function (r) {
    if (r.id === id) {
      Object.assign(r, patch)
      hit = r
    }
  })
  save()
  return hit
}

function query(name, filter) {
  return all(name).filter(filter || function () { return true })
}

function findOne(name, filter) {
  return query(name, filter)[0]
}

/* ---------- 用户 ---------- */

function upsertUser(openid, patch) {
  const exist = findOne('users', function (u) { return u.openid === openid })
  if (exist) {
    Object.assign(exist, patch || {})
    save()
    return exist
  }
  return insert('users', Object.assign({
    openid: openid,
    nickName: '微信用户',
    avatarUrl: '',
    dailyGoal: config.study.dailyGoal,
    vocabEstimate: null,
    recommendModuleId: '',
    createdAt: util.now()
  }, patch || {}))
}

function reset() {
  state = Object.assign({}, EMPTY)
  save()
}

module.exports = {
  all: all,
  insert: insert,
  update: update,
  query: query,
  findOne: findOne,
  upsertUser: upsertUser,
  reset: reset
}
