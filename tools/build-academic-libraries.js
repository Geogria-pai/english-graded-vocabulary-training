#!/usr/bin/env node
/**
 * Generate compact, fully enriched local data for the 5000–7000 and 7000–9000 libraries.
 * Usage: node tools/build-academic-libraries.js <5000-7000.txt> <7000-9000.txt>
 */
const fs = require('fs')
const path = require('path')

const sourceA = process.argv[2]
const sourceB = process.argv[3]
if (!sourceA || !sourceB) {
  console.error('Usage: node tools/build-academic-libraries.js <5000-7000.txt> <7000-9000.txt>')
  process.exit(1)
}

const root = path.join(__dirname, '..')
const partialPath = path.join(root, 'mock/academic-5000-9000.partial.json')
const outputA = path.join(root, 'mock/academic-5000-7000.js')
const outputB = path.join(root, 'mock/academic-7000-9000.js')
const data = fs.existsSync(partialPath) ? JSON.parse(fs.readFileSync(partialPath, 'utf8')) : {}

function readWords(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .map(function (line) { return line.trim().toLowerCase() })
    .filter(Boolean)
}

const wordsA = readWords(sourceA)
const wordsB = readWords(sourceB)
const allWords = wordsA.concat(wordsB)
let finished = allWords.filter(function (word) { return data[word] }).length

const MANUAL_FIXES = {
  communism: {
    example: 'The book examines the history of communism in Europe.',
    exampleCn: '这本书探讨了共产主义在欧洲的历史。'
  },
  condom: {
    example: 'Using a condom can help prevent sexually transmitted infections.',
    exampleCn: '使用安全套有助于预防性传播感染。'
  },
  contemporaries: {
    phonetic: '/kənˈtempəreriz/'
  }
}

function clean(value) {
  return String(value || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function compactMeaning(value) {
  return clean(value).split('；').filter(Boolean).slice(0, 3).join('；')
}

function readTranslation(word) {
  const list = []
  const groups = word && word.trs ? word.trs : []
  groups.forEach(function (group) {
    const rows = group && group.tr ? group.tr : []
    rows.forEach(function (row) {
      const items = row && row.l && row.l.i ? row.l.i : []
      items.forEach(function (item) {
        const text = clean(item)
        if (text && list.indexOf(text) < 0) list.push(text)
      })
    })
  })
  return list.slice(0, 3)
}

function parsePayload(query, payload) {
  const ecWord = payload && payload.ec && payload.ec.word && payload.ec.word[0]
  const translations = readTranslation(ecWord)
  let pos = ''
  const meanings = translations.map(function (line) {
    const match = line.match(/^([a-z]+\.(?:\/[a-z]+\.)*)\s*/i)
    if (match && !pos) pos = match[1]
    return match ? line.slice(match[0].length) : line
  }).filter(Boolean)

  if (!meanings.length && payload && payload.web_trans && payload.web_trans['web-translation']) {
    const first = payload.web_trans['web-translation'][0]
    const trans = first && first.trans && first.trans[0]
    if (trans && trans.value) meanings.push(clean(trans.value))
  }

  const pairs = payload && payload.blng_sents_part && payload.blng_sents_part['sentence-pair']
  const pair = Array.isArray(pairs) ? pairs.filter(function (item) {
    return item && item.sentence && item['sentence-translation']
  })[0] : null

  return {
    phonetic: ecWord && (ecWord.usphone || ecWord.ukphone) ? '/' + (ecWord.usphone || ecWord.ukphone) + '/' : '',
    pos: pos || 'word',
    meaning: compactMeaning(meanings.join('；')) || '释义暂未获取',
    example: pair ? clean(pair.sentence) : 'Please learn how to use "' + query + '" in context.',
    exampleCn: pair ? clean(pair['sentence-translation']) : '请结合语境学习单词“' + query + '”。'
  }
}

async function fetchJson(url, attempt) {
  const controller = new AbortController()
  const timer = setTimeout(function () { controller.abort() }, 15000)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 VocabularyBuilder/1.0' }
    })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    return await response.json()
  } catch (error) {
    if (attempt < 2) {
      await new Promise(function (resolve) { setTimeout(resolve, 600 * (attempt + 1)) })
      return fetchJson(url, attempt + 1)
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

async function enrich(word) {
  try {
    const payload = await fetchJson('https://dict.youdao.com/jsonapi?q=' + encodeURIComponent(word), 0)
    data[word] = parsePayload(word, payload)
  } catch (error) {
    data[word] = {
      phonetic: '',
      pos: 'word',
      meaning: '释义暂未获取',
      example: 'Please learn how to use "' + word + '" in context.',
      exampleCn: '请结合语境学习单词“' + word + '”。'
    }
  }
  finished += 1
  if (finished % 25 === 0 || finished === allWords.length) {
    fs.writeFileSync(partialPath, JSON.stringify(data), 'utf8')
    console.log('PROGRESS ' + finished + '/' + allWords.length)
  }
}

async function worker(queue) {
  while (queue.length) {
    const word = queue.shift()
    if (!data[word]) await enrich(word)
  }
}

function writeCompact(file, exportName, words, description) {
  const rows = words.map(function (word) {
    const item = data[word]
    return [word, item.phonetic, item.pos, item.meaning, item.example, item.exampleCn]
  })
  const content = '/** Generated compact metadata: ' + description + '. */\n' +
    'const RAW = ' + JSON.stringify(rows) + '\n' +
    'const ' + exportName + ' = RAW.map(function (r) { return { word: r[0], phonetic: r[1], pos: r[2], meaning: r[3], example: r[4], exampleCn: r[5] } })\n' +
    'module.exports = { ' + exportName + ': ' + exportName + ' }\n'
  fs.writeFileSync(file, content, 'utf8')
}

async function main() {
  if (wordsA.length !== 2000 || wordsB.length !== 2000) throw new Error('Each source file must contain exactly 2000 words')
  const queue = allWords.filter(function (word) { return !data[word] })
  const workers = []
  for (let i = 0; i < 8; i++) workers.push(worker(queue))
  await Promise.all(workers)
  Object.keys(MANUAL_FIXES).forEach(function (word) {
    if (data[word]) Object.assign(data[word], MANUAL_FIXES[word])
  })
  writeCompact(outputA, 'ACADEMIC_5000_7000', wordsA, '5000–7000 academic exam vocabulary')
  writeCompact(outputB, 'ACADEMIC_7000_9000', wordsB, '7000–9000 academic exam vocabulary')
  if (fs.existsSync(partialPath)) fs.unlinkSync(partialPath)
  console.log('DONE ' + wordsA.length + '+' + wordsB.length)
}

main().catch(function (error) {
  console.error(error)
  process.exitCode = 1
})
