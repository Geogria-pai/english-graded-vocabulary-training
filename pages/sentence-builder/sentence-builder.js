const api = require('../../services/api')
const util = require('../../utils/util')

Page({
  data: {
    loading: true,
    checking: false,
    allWords: [],
    filteredWords: [],
    selectedWords: [],
    selectedMap: {},
    searchText: '',
    randomCount: 2,
    sentence: '',
    result: null
  },

  onLoad: function () {
    this.loadWords()
  },

  loadWords: function () {
    const words = api.getLearnedWords()
    this.setData({ loading: false, allWords: words, filteredWords: words })
  },

  onSearch: function (e) {
    const value = String(e.detail.value || '').trim().toLowerCase()
    const filtered = this.data.allWords.filter(function (item) {
      return !value || String(item.word).toLowerCase().indexOf(value) >= 0 || String(item.meaning || '').indexOf(value) >= 0
    })
    this.setData({ searchText: value, filteredWords: filtered })
  },

  toggleWord: function (e) {
    const id = e.currentTarget.dataset.id
    const map = Object.assign({}, this.data.selectedMap)
    if (map[id]) delete map[id]
    else map[id] = true
    this.applySelection(map)
  },

  removeWord: function (e) {
    const map = Object.assign({}, this.data.selectedMap)
    delete map[e.currentTarget.dataset.id]
    this.applySelection(map)
  },

  applySelection: function (map) {
    const selected = this.data.allWords.filter(function (item) { return !!map[item.id] })
    this.setData({ selectedMap: map, selectedWords: selected, result: null })
  },

  changeCount: function (e) {
    const delta = Number(e.currentTarget.dataset.delta || 0)
    this.setData({ randomCount: util.clamp(this.data.randomCount + delta, 2, 8) })
  },

  randomSelect: function () {
    if (this.data.allWords.length < 2) return util.toast('至少学习2个单词后才能系统选词')
    const selected = util.sample(this.data.allWords, Math.min(this.data.randomCount, this.data.allWords.length))
    const map = {}
    selected.forEach(function (item) { map[item.id] = true })
    this.applySelection(map)
  },

  onSentenceInput: function (e) {
    this.setData({ sentence: e.detail.value, result: null })
  },

  check: function () {
    const self = this
    if (this.data.selectedWords.length < 2) return util.toast('请至少选择2个单词')
    if (!String(this.data.sentence).trim()) return util.toast('请先输入你造的句子')
    this.setData({ checking: true, result: null })
    api.checkSentence({ words: this.data.selectedWords, sentence: this.data.sentence }).then(function (result) {
      self.setData({ checking: false, result: result })
    }).catch(function (err) {
      self.setData({ checking: false })
      util.toast((err && err.errMsg) || '评改失败，请稍后再试')
    })
  }
})
