/**
 * 英文朗读器。
 * 真机先用 wx.downloadFile 下载音频，再播放本地临时文件，避免直接播放
 * 远程 URL 在不同基础库和真机上的兼容问题。
 * 发布前需在微信公众平台把 https://dict.youdao.com 加入 downloadFile 合法域名。
 */
const LOCAL_SPEECH = require('../config/speech-assets')
const loadedPackages = {}

function loadAudioPackage(name, success, fail) {
  if (name === 'speech-audio-1') return require('../speech-audio-1/audio.js', success, fail)
  if (name === 'speech-audio-2') return require('../speech-audio-2/audio.js', success, fail)
  if (name === 'speech-audio-3') return require('../speech-audio-3/audio.js', success, fail)
  if (name === 'speech-audio-4') return require('../speech-audio-4/audio.js', success, fail)
  fail({ errMsg: '未找到例句音频包' })
}

const TTS_DOMAIN = 'https://dict.youdao.com'
const TTS_URL = TTS_DOMAIN + '/dictvoice?type=2&audio='

function createSpeechPlayer(onState) {
  const audio = wx.createInnerAudioContext()
  const cache = {}
  let queue = []
  let current = null
  let downloadTask = null
  let destroyed = false
  let generation = 0
  let errorNotified = false
  let readyTimer = null
  let pendingPlayToken = 0

  audio.obeyMuteSwitch = false
  audio.autoplay = false
  audio.volume = 1

  function emit(playing, detail) {
    if (typeof onState === 'function') onState(playing, detail || {})
  }

  function notifyError(error) {
    if (!errorNotified && wx.showToast) {
      errorNotified = true
      wx.showToast({
        title: '发音加载失败，请检查网络或语音域名设置',
        icon: 'none',
        duration: 2600
      })
    }
    emit(false, { error: error || { errMsg: 'audio load failed' } })
  }

  function playLocal(path, token) {
    if (destroyed || token !== generation) return
    pendingPlayToken = token
    if (readyTimer) clearTimeout(readyTimer)
    // 某些 iOS 微信版本 onCanplay 回调较慢，以定时重试作为兼容兜底。
    readyTimer = setTimeout(function () {
      if (!destroyed && pendingPlayToken === token && token === generation) audio.play()
    }, 600)
    audio.src = path
  }

  function downloadAndPlay(text, token) {
    // Only the two new CET libraries use this player. Original libraries use speech.js unchanged.
    const asset = LOCAL_SPEECH[text]
    if (asset) {
      if (loadedPackages[asset.name]) return playLocal(asset.path, token)
      loadAudioPackage(asset.name,
        function () {
          if (destroyed || token !== generation) return
          loadedPackages[asset.name] = true
          playLocal(asset.path, token)
        },
        function (error) {
          if (!destroyed && token === generation) handleItemError(error, token)
        }
      )
      return
    }
    const url = TTS_URL + encodeURIComponent(text)
    downloadTask = wx.downloadFile({
      url: url,
      timeout: 15000,
      success: function (res) {
        downloadTask = null
        if (destroyed || token !== generation) return
        if (res.statusCode >= 200 && res.statusCode < 300 && res.tempFilePath) {
          cache[text] = res.tempFilePath
          playLocal(res.tempFilePath, token)
          return
        }
        handleItemError({ errMsg: '语音下载失败 HTTP ' + res.statusCode }, token)
      },
      fail: function (error) {
        downloadTask = null
        if (destroyed || token !== generation) return
        handleItemError(error, token)
      }
    })
  }

  function playNext(token) {
    if (destroyed || token !== generation) return
    if (!queue.length) {
      current = null
      emit(false)
      return
    }
    current = queue.shift()
    const cachedPath = cache[current]
    if (cachedPath) playLocal(cachedPath, token)
    else downloadAndPlay(current, token)
  }

  function handleItemError(error, token) {
    console.warn('[cet-speech]', error)
    if (destroyed || token !== generation) return
    pendingPlayToken = 0
    if (readyTimer) clearTimeout(readyTimer)
    readyTimer = null
    if (current) delete cache[current]
    if (queue.length) {
      playNext(token)
    } else {
      current = null
      notifyError(error)
    }
  }

  audio.onCanplay(function () {
    const token = pendingPlayToken
    if (!destroyed && token && token === generation) audio.play()
  })
  audio.onPlay(function () {
    pendingPlayToken = 0
    if (readyTimer) clearTimeout(readyTimer)
    readyTimer = null
    emit(true)
  })
  audio.onEnded(function () { playNext(generation) })
  audio.onError(function (error) { handleItemError(error, generation) })

  return {
    play: function (texts) {
      const list = Array.isArray(texts) ? texts : [texts]
      generation += 1
      const token = generation
      errorNotified = false
      queue = list.map(function (item) { return String(item || '').trim() }).filter(Boolean)
      current = null
      if (downloadTask && downloadTask.abort) downloadTask.abort()
      downloadTask = null
      pendingPlayToken = 0
      if (readyTimer) clearTimeout(readyTimer)
      readyTimer = null
      audio.stop()
      playNext(token)
    },
    stop: function () {
      generation += 1
      queue = []
      current = null
      if (downloadTask && downloadTask.abort) downloadTask.abort()
      downloadTask = null
      pendingPlayToken = 0
      if (readyTimer) clearTimeout(readyTimer)
      readyTimer = null
      audio.stop()
      emit(false)
    },
    destroy: function () {
      destroyed = true
      generation += 1
      queue = []
      current = null
      if (downloadTask && downloadTask.abort) downloadTask.abort()
      downloadTask = null
      pendingPlayToken = 0
      if (readyTimer) clearTimeout(readyTimer)
      readyTimer = null
      audio.destroy()
    }
  }
}

module.exports = {
  createSpeechPlayer: createSpeechPlayer,
  TTS_DOMAIN: TTS_DOMAIN
}
