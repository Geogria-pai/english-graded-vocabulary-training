#!/usr/bin/env node
/** Compact all local word metadata with a shared reversible phrase dictionary. */
const fs = require('fs')
const path = require('path')
const root = path.join(__dirname, '..')

function loadOxford() {
  const enriched = require(path.join(root, 'mock/oxford-3000-5000-enriched'))
  if (enriched.getOxfordWords && enriched.getOxfordMeta) {
    return enriched.getOxfordWords().map(function (word) {
      return Object.assign({ word: word }, enriched.getOxfordMeta(word))
    })
  }
  const words = require(path.join(root, 'mock/oxford-3000-5000')).OXFORD_3000_5000
  return words.map(function (word) {
    return Object.assign({ word: word }, enriched.OXFORD_3000_5000_ENRICHED[word] || {})
  })
}

function loadAcademic(file, arrayName, getterName) {
  const mod = require(path.join(root, 'mock/' + file))
  if (mod[getterName]) return mod[getterName](0, 2000)
  return mod[arrayName]
}

const oxford = loadOxford()
const academicA = loadAcademic('academic-5000-7000', 'ACADEMIC_5000_7000', 'getAcademic50007000')
const academicB = loadAcademic('academic-7000-9000', 'ACADEMIC_7000_9000', 'getAcademic70009000')
const allRows = oxford.concat(academicA, academicB)

function buildDictionary(rows) {
  const counts = new Map()
  rows.forEach(function (row) {
    ;['meaning', 'example', 'exampleCn'].forEach(function (field) {
      const text = String(row[field] || '')
      const units = []
      const re = /[A-Za-z]+(?:[ ’'][A-Za-z]+)?|[\u3400-\u9fff]|[^A-Za-z\u3400-\u9fff]/g
      let match
      while ((match = re.exec(text))) units.push(match[0])
      const seen = {}
      for (let size = 2; size <= 6; size++) {
        for (let index = 0; index + size <= units.length; index++) {
          const phrase = units.slice(index, index + size).join('')
          if (Buffer.byteLength(phrase) > 3 && phrase.indexOf('\n') < 0) seen[phrase] = true
        }
      }
      Object.keys(seen).forEach(function (phrase) {
        counts.set(phrase, (counts.get(phrase) || 0) + 1)
      })
    })
  })
  return Array.from(counts.entries()).map(function (entry) {
    const phrase = entry[0]
    const count = entry[1]
    return {
      phrase: phrase,
      count: count,
      score: (Buffer.byteLength(phrase) - 3) * count - Buffer.byteLength(JSON.stringify(phrase)) - 1
    }
  }).filter(function (item) {
    return item.count >= 3 && item.score > 8
  }).sort(function (a, b) {
    return b.score - a.score
  }).slice(0, 1024).map(function (item) { return item.phrase })
}

const dictionary = buildDictionary(allRows)

function encode(value) {
  let text = String(value || '')
  dictionary.forEach(function (phrase, index) {
    text = text.split(phrase).join(String.fromCharCode(0xE000 + index))
  })
  return text
}

function rawRows(rows) {
  return rows.map(function (row) {
    return [
      row.word,
      row.phonetic || '',
      row.pos || '',
      encode(row.meaning),
      encode(row.example),
      encode(row.exampleCn)
    ]
  })
}

function writeCodec() {
  const content = '/** Generated shared phrase dictionary for compact local word data. */\n' +
    'const DICTIONARY=' + JSON.stringify(dictionary) + '\n' +
    'const TOKEN_RE=/[\\uE000-\\uE3FF]/g\n' +
    'function decode(value){return String(value||\'\').replace(TOKEN_RE,function(token){return DICTIONARY[token.charCodeAt(0)-0xE000]||token})}\n' +
    'function decodeRow(row){return {word:row[0],phonetic:row[1],pos:row[2],meaning:decode(row[3]),example:decode(row[4]),exampleCn:decode(row[5])}}\n' +
    'module.exports={decode:decode,decodeRow:decodeRow}\n'
  fs.writeFileSync(path.join(root, 'mock/word-data-codec.js'), content, 'utf8')
}

function writeOxford(rows) {
  const content = '/** Generated compact metadata for the Oxford 3000–5000 list. */\n' +
    'const decodeRow=require(\'./word-data-codec\').decodeRow\n' +
    'const RAW=' + JSON.stringify(rawRows(rows)) + '\n' +
    'const INDEX={};RAW.forEach(function(row,index){INDEX[row[0]]=index})\n' +
    'function getOxfordWords(){return RAW.map(function(row){return row[0]})}\n' +
    'function getOxfordRows(start,count){return RAW.slice(start,start+count).map(decodeRow)}\n' +
    'function getOxfordMeta(word){const index=INDEX[String(word||\'\').toLowerCase()];return index===undefined?{}:decodeRow(RAW[index])}\n' +
    'module.exports={getOxfordWords:getOxfordWords,getOxfordRows:getOxfordRows,getOxfordMeta:getOxfordMeta}\n'
  fs.writeFileSync(path.join(root, 'mock/oxford-3000-5000-enriched.js'), content, 'utf8')
}

function writeAcademic(file, getterName, rows, description) {
  const content = '/** Generated compact metadata: ' + description + '. */\n' +
    'const decodeRow=require(\'./word-data-codec\').decodeRow\n' +
    'const RAW=' + JSON.stringify(rawRows(rows)) + '\n' +
    'function ' + getterName + '(start,count){return RAW.slice(start,start+count).map(decodeRow)}\n' +
    'module.exports={' + getterName + ':' + getterName + '}\n'
  fs.writeFileSync(path.join(root, 'mock/' + file), content, 'utf8')
}

writeCodec()
writeOxford(oxford)
writeAcademic('academic-5000-7000.js', 'getAcademic50007000', academicA, '5000–7000 academic exam vocabulary')
writeAcademic('academic-7000-9000.js', 'getAcademic70009000', academicB, '7000–9000 academic exam vocabulary')
console.log('COMPACTED dictionary=' + dictionary.length + ' words=' + allRows.length)
