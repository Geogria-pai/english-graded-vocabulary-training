/**
 * Build local learning metadata for the Oxford 3000–5000 word list.
 * Run with: node tools/enrich-oxford.js
 */
const fs = require('fs')
const path = require('path')
const { OXFORD_3000_5000 } = require('../mock/oxford-3000-5000')

const partialPath = path.join(__dirname, '../mock/oxford-3000-5000-enriched.partial.json')
const outputPath = path.join(__dirname, '../mock/oxford-3000-5000-enriched.js')
const data = fs.existsSync(partialPath) ? JSON.parse(fs.readFileSync(partialPath, 'utf8')) : {}
let finished = Object.keys(data).length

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
  const parts = clean(value).split('；').filter(Boolean)
  return parts.slice(0, 3).join('；')
}

function readTranslation(word) {
  const list = []
  const trs = word && word.trs ? word.trs : []
  trs.forEach(function (group) {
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

  const fallbackExample = 'Please learn how to use "' + query + '" in context.'
  const fallbackExampleCn = '请结合语境学习单词“' + query + '”。'
  return {
    phonetic: ecWord && (ecWord.usphone || ecWord.ukphone) ? '/' + (ecWord.usphone || ecWord.ukphone) + '/' : '',
    pos: pos || 'word',
    meaning: compactMeaning(meanings.join('；')) || '释义暂未获取',
    example: pair ? clean(pair.sentence) : fallbackExample,
    exampleCn: pair ? clean(pair['sentence-translation']) : fallbackExampleCn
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
      await new Promise(function (resolve) { setTimeout(resolve, 700 * (attempt + 1)) })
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
  if (finished % 25 === 0 || finished === OXFORD_3000_5000.length) {
    fs.writeFileSync(partialPath, JSON.stringify(data), 'utf8')
    console.log('PROGRESS ' + finished + '/' + OXFORD_3000_5000.length)
  }
}

async function worker(queue) {
  while (queue.length) {
    const word = queue.shift()
    if (!data[word]) await enrich(word)
  }
}

async function main() {
  const queue = OXFORD_3000_5000.filter(function (word) { return !data[word] })
  const workers = []
  for (let i = 0; i < 6; i++) workers.push(worker(queue))
  await Promise.all(workers)

  const ordered = {}
  OXFORD_3000_5000.forEach(function (word) { ordered[word] = data[word] })
  const content = '/** Generated local metadata for the Oxford 3000–5000 list. */\n' +
    'const OXFORD_3000_5000_ENRICHED = ' + JSON.stringify(ordered, null, 2) + '\n\n' +
    'module.exports = { OXFORD_3000_5000_ENRICHED: OXFORD_3000_5000_ENRICHED }\n'
  fs.writeFileSync(outputPath, content, 'utf8')
  if (fs.existsSync(partialPath)) fs.unlinkSync(partialPath)
  console.log('DONE ' + Object.keys(ordered).length)
}

main().catch(function (error) {
  console.error(error)
  process.exitCode = 1
})
