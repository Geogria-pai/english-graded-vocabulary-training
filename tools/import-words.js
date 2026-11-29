#!/usr/bin/env node
/**
 * 词表导入工具：Excel / CSV / JSON -> 课节 JSON
 *
 * 用法：
 *   node tools/import-words.js <input.xlsx|csv|json> [moduleId] [lessonIndex]
 *   例：node tools/import-words.js ./词表.xlsx m_3000_5000 1
 *
 * 输出：data/lesson-<moduleId>-L<lessonIndex>.json
 *      （在小程序「内容导入」页选择该 JSON 即可导入；也可由后端 POST /admin/import 直接入库）
 *
 * Excel 表头支持中英文字段：
 *   word/单词, phonetic/音标, pos/词性, meaning/释义,
 *   example/例句, exampleCn/例句翻译, collocation/搭配, mnemonic/巧记
 */
const fs = require('fs')
const path = require('path')

const FIELDS = ['word', 'phonetic', 'pos', 'meaning', 'example', 'exampleCn', 'collocation', 'mnemonic']
const ALIAS = {
  单词: 'word', 词汇: 'word',
  音标: 'phonetic',
  词性: 'pos',
  释义: 'meaning', 中文释义: 'meaning',
  例句: 'example',
  例句翻译: 'exampleCn', 例句中文: 'exampleCn',
  搭配: 'collocation',
  巧记: 'mnemonic', 记忆: 'mnemonic'
}

function readExcel(file) {
  let XLSX
  try {
    XLSX = require('xlsx')
  } catch (e) {
    throw new Error('解析 Excel 需要 xlsx 依赖，请先执行：npm i xlsx')
  }
  const wb = XLSX.readFile(file)
  const sheet = wb.Sheets[wb.SheetNames[0]]
  return XLSX.utils.sheet_to_json(sheet, { defval: '' })
}

function readCsv(file) {
  const text = fs.readFileSync(file, 'utf8')
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(function (l) { return l.trim() })
  if (!lines.length) return []
  const headers = lines[0].split(',').map(function (h) { return h.trim().replace(/"/g, '') })
  return lines.slice(1).map(function (line) {
    const cells = line.split(',').map(function (c) { return c.trim().replace(/"/g, '') })
    const row = {}
    headers.forEach(function (h, i) { row[h] = cells[i] || '' })
    return row
  })
}

function readJson(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  return Array.isArray(data) ? data : (data.rows || [])
}

function normalize(rows) {
  return rows.map(function (r) {
    const o = {}
    Object.keys(r).forEach(function (k) {
      const key = (ALIAS[k] || k || '').trim()
      if (FIELDS.indexOf(key) >= 0) o[key] = String(r[k] || '').trim()
    })
    FIELDS.forEach(function (f) { if (o[f] === undefined) o[f] = '' })
    return o
  }).filter(function (r) { return r.word && r.meaning })
}

function main() {
  const argv = process.argv.slice(2)
  if (!argv.length) {
    console.log('用法：node tools/import-words.js <input.xlsx|csv|json> [moduleId] [lessonIndex]')
    process.exit(1)
  }
  const input = argv[0]
  const moduleId = argv[1] || 'm_3000_5000'
  const lessonIndex = Number(argv[2] || 1)

  let raw
  if (/\.json$/i.test(input)) raw = readJson(input)
  else if (/\.csv$/i.test(input)) raw = readCsv(input)
  else raw = readExcel(input)

  const rows = normalize(raw)
  if (!rows.length) {
    console.error('没有解析到有效词条（word / meaning 为必填）')
    process.exit(1)
  }

  const outDir = path.join(__dirname, '..', 'data')
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir)
  const outFile = path.join(outDir, 'lesson-' + moduleId + '-L' + lessonIndex + '.json')
  fs.writeFileSync(outFile, JSON.stringify({ moduleId: moduleId, lessonIndex: lessonIndex, rows: rows }, null, 2), 'utf8')

  console.log('解析 ' + raw.length + ' 行，有效 ' + rows.length + ' 条')
  console.log('输出：' + outFile)
  console.log('示例：' + JSON.stringify(rows[0]))
}

try {
  main()
} catch (e) {
  console.error('导入失败：' + e.message)
  process.exit(1)
}
