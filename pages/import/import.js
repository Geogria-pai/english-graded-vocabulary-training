const api = require('../../services/api')
const config = require('../../config/index')
const util = require('../../utils/util')
const { getOxfordMeta } = require('../../mock/oxford-3000-5000-enriched')

const FIELDS = ['word', 'phonetic', 'pos', 'meaning', 'example', 'exampleCn', 'collocation', 'mnemonic']

function cleanCell(value) {
  return String(value || '').replace(/^\s+|\s+$/g, '')
}

function decodeXml(text) {
  return String(text || '')
    .replace(/<w:tab\s*\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, function (_, code) { return String.fromCharCode(Number(code)) })
}

function splitLine(line) {
  if (line.indexOf('\t') >= 0) return line.split('\t')
  if (line.indexOf('|') >= 0) return line.split('|')
  if (line.indexOf(',') >= 0) return line.split(',')
  return [line]
}

function headerField(value) {
  const key = cleanCell(value).toLowerCase()
  const map = {
    word: 'word', '单词': 'word',
    phonetic: 'phonetic', '音标': 'phonetic',
    pos: 'pos', '词性': 'pos',
    meaning: 'meaning', '释义': 'meaning', '中文': 'meaning',
    example: 'example', '例句': 'example',
    examplecn: 'exampleCn', '例句翻译': 'exampleCn', '例句中文': 'exampleCn',
    collocation: 'collocation', '搭配': 'collocation',
    mnemonic: 'mnemonic', '助记': 'mnemonic'
  }
  return map[key] || ''
}

function buildRow(raw) {
  const word = cleanCell(raw.word).replace(/^['"“”]|['"“”]$/g, '')
  if (!word || !/[a-z]/i.test(word)) return null
  const known = getOxfordMeta(word)
  const row = {}
  FIELDS.forEach(function (field) {
    row[field] = cleanCell(raw[field]) || cleanCell(known[field])
  })
  row.word = word
  row.pos = row.pos || 'word'
  row.meaning = row.meaning || '释义待补充'
  row.example = row.example || ('Please learn how to use "' + word + '" in context.')
  row.exampleCn = row.exampleCn || ('请结合语境学习单词“' + word + '”。')
  return row
}

function parseTextRows(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)
    .map(cleanCell).filter(Boolean)
  if (!lines.length) return []

  const first = splitLine(lines[0]).map(cleanCell)
  const mappedHeader = first.map(headerField)
  const hasHeader = mappedHeader.indexOf('word') >= 0
  const rows = []
  const seen = {}

  lines.slice(hasHeader ? 1 : 0).forEach(function (line) {
    const cells = splitLine(line).map(cleanCell)
    let raw = {}
    if (hasHeader) {
      mappedHeader.forEach(function (field, index) {
        if (field) raw[field] = cells[index] || ''
      })
    } else if (cells.length >= 6) {
      raw = {
        word: cells[0], phonetic: cells[1], pos: cells[2], meaning: cells[3],
        example: cells[4], exampleCn: cells[5], collocation: cells[6], mnemonic: cells[7]
      }
    } else {
      raw = { word: cells[0], meaning: cells[1], example: cells[2], exampleCn: cells[3] }
    }
    const row = buildRow(raw)
    const key = row && row.word.toLowerCase()
    if (row && !seen[key]) {
      seen[key] = true
      rows.push(row)
    }
  })
  return rows
}

Page({
  data: {
    modules: [],
    moduleIndex: 0,
    moduleId: '',
    lessonIndex: 1,
    maxLesson: 40,
    wordsPerLesson: 50,
    fileName: '',
    fileType: '',
    fileTypeLabel: '',
    rows: [],
    preview: [],
    error: '',
    importing: false,
    importProgress: ''
  },

  onLoad: function () {
    const mods = config.modules
    this.setData({
      modules: mods.map(function (m) {
        const range = m.range ? m.range[0] + '–' + m.range[1] : ''
        return m.name + (range ? '（' + range + '）' : '')
      }),
      moduleId: mods[0] ? mods[0].id : '',
      maxLesson: mods[0] ? mods[0].lessonCount : 40,
      wordsPerLesson: mods[0] ? mods[0].wordsPerLesson : 50
    })
  },

  onModuleChange: function (e) {
    const index = Number(e.detail.value)
    const module = config.modules[index]
    this.setData({
      moduleIndex: index,
      moduleId: module.id,
      maxLesson: module.lessonCount,
      wordsPerLesson: module.wordsPerLesson,
      lessonIndex: Math.min(this.data.lessonIndex, module.lessonCount)
    })
  },

  onLessonInput: function (e) {
    const value = Number(e.detail.value)
    this.setData({ lessonIndex: util.clamp(isNaN(value) ? 1 : value, 1, this.data.maxLesson) })
  },

  chooseFile: function () {
    const self = this
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['txt', 'doc', 'docx', 'json'],
      success: function (res) {
        const file = res.tempFiles[0]
        if (!file) return
        const ext = String(file.name || '').split('.').pop().toLowerCase()
        self.setData({
          fileName: file.name,
          fileType: ext,
          fileTypeLabel: ext.toUpperCase(),
          error: '',
          rows: [],
          preview: [],
          importProgress: ''
        })
        if (ext === 'txt') self.readText(file.path)
        else if (ext === 'json') self.readJson(file.path)
        else if (ext === 'docx') self.readDocx(file.path)
        else self.readLegacyDoc(file.path)
      },
      fail: function (error) {
        if (error && error.errMsg && error.errMsg.indexOf('cancel') < 0) util.toast('选择文件失败')
      }
    })
  },

  setParsedRows: function (rows) {
    if (!rows.length) {
      this.setData({ error: '没有识别到有效单词，请检查文件格式', rows: [], preview: [] })
      return
    }
    const lessons = Math.ceil(rows.length / (this.data.wordsPerLesson || 50))
    this.setData({
      rows: rows,
      preview: rows.slice(0, 5),
      error: '',
      importProgress: '识别到 ' + rows.length + ' 个单词，预计写入 ' + lessons + ' 节课'
    })
  },

  readText: function (path) {
    try {
      const text = wx.getFileSystemManager().readFileSync(path, 'utf8')
      this.setParsedRows(parseTextRows(text))
    } catch (error) {
      this.setData({ error: 'TXT解析失败：请将文件保存为UTF-8编码' })
    }
  },

  readJson: function (path) {
    try {
      const text = wx.getFileSystemManager().readFileSync(path, 'utf8')
      const data = JSON.parse(text)
      const source = Array.isArray(data) ? data : (data.rows || [])
      this.setParsedRows(source.map(buildRow).filter(Boolean))
    } catch (error) {
      this.setData({ error: 'JSON解析失败：请检查文件格式' })
    }
  },

  readDocx: function (path) {
    const self = this
    const fs = wx.getFileSystemManager()
    if (!fs.unzip) {
      this.setData({ error: '当前微信版本不支持解析DOCX，请升级微信后重试' })
      return
    }
    const target = wx.env.USER_DATA_PATH + '/word_import_' + Date.now()
    wx.showLoading({ title: '解析Word' })
    fs.unzip({
      zipFilePath: path,
      targetPath: target,
      success: function () {
        try {
          const xml = fs.readFileSync(target + '/word/document.xml', 'utf8')
          self.setParsedRows(parseTextRows(decodeXml(xml)))
        } catch (error) {
          self.setData({ error: 'DOCX正文读取失败，请确认文档未损坏' })
        }
      },
      fail: function () {
        self.setData({ error: 'DOCX解析失败，请用Word重新另存为.docx后再试' })
      },
      complete: function () {
        wx.hideLoading()
        try { fs.rmdirSync(target, true) } catch (e) {}
      }
    })
  },

  readLegacyDoc: function (path) {
    try {
      const fs = wx.getFileSystemManager()
      const buffer = fs.readFileSync(path)
      const bytes = new Uint8Array(buffer)
      const isOle = bytes.length > 8 && bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0
      if (isOle) {
        this.setData({ error: '旧版.doc是二进制格式，小程序无法安全读取。请在Word中“另存为”DOCX或TXT后导入。' })
        return
      }
      this.readText(path)
    } catch (error) {
      this.setData({ error: 'DOC读取失败，请另存为DOCX或TXT后导入' })
    }
  },

  doImport: function () {
    const self = this
    if (this.data.importing) return
    if (!this.data.rows.length) return util.toast('请先选择词库文件')
    const perLesson = this.data.wordsPerLesson || 50
    const availableLessons = this.data.maxLesson - this.data.lessonIndex + 1
    const maxRows = availableLessons * perLesson
    const rows = this.data.rows.slice(0, maxRows)
    const chunks = []
    for (let index = 0; index < rows.length; index += perLesson) {
      chunks.push(rows.slice(index, index + perLesson))
    }
    if (!chunks.length) return util.toast('没有可导入的课节')

    this.setData({ importing: true, importProgress: '正在导入 0/' + chunks.length + ' 节' })
    let chain = Promise.resolve()
    chunks.forEach(function (chunk, index) {
      chain = chain.then(function () {
        self.setData({ importProgress: '正在导入 ' + (index + 1) + '/' + chunks.length + ' 节' })
        return api.importWords({
          moduleId: self.data.moduleId,
          lessonIndex: self.data.lessonIndex + index,
          rows: chunk
        })
      })
    })
    chain.then(function () {
      self.setData({ importing: false, importProgress: '导入完成' })
      const omitted = self.data.rows.length - rows.length
      wx.showModal({
        title: '导入成功',
        content: '已导入 ' + rows.length + ' 个单词到 ' + chunks.length + ' 节课' +
          (omitted > 0 ? '；另有 ' + omitted + ' 个单词因超出剩余课节未导入' : ''),
        showCancel: false
      })
    }).catch(function (error) {
      self.setData({ importing: false, importProgress: '' })
      util.toast((error && error.message) || '导入失败')
    })
  },

  resetDemo: function () {
    const self = this
    wx.showModal({
      title: '清空本地数据',
      content: '将清空学习、测试记录和导入词表，确定吗？',
      success: function (res) {
        if (!res.confirm) return
        require('../../mock/db').reset()
        wx.removeStorageSync(config.storageKeys.wordOverride)
        wx.removeStorageSync(config.storageKeys.wordStatus)
        wx.removeStorageSync(config.storageKeys.wrongBook)
        wx.removeStorageSync(config.storageKeys.dailyDictation)
        wx.removeStorageSync(config.storageKeys.dictationHistory)
        wx.removeStorageSync(config.storageKeys.weeklyReportSetting)
        require('../../utils/offline').clear()
        require('../../mock/seed').clearCache()
        util.toast('已清空', 'success')
        self.setData({ rows: [], preview: [], fileName: '', importProgress: '' })
      }
    })
  }
})
