import { catalog, files, fresh, hasMarks, last, offset, requirements, tasks } from './game.js'
import { endings } from './data/ending.js'

const version = 1
const prefix = 'rain-trace:'
const tag = 'rain-trace'
const integer = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max
const unique = (a, max, valid) => Array.isArray(a) && a.length <= max && new Set(a).size === a.length && a.every(valid)
const endingKey = k => typeof k === 'string' && Object.hasOwn(endings, k)

function validStage(s) {
  if (s.stage === 'ending') {
    return s.ch === last && endingKey(s.ending) && (s.ending !== 'D' || hasMarks(s))
  }
  if (s.ending !== null) return false
  if (s.stage === 'intro') return s.done === offset(s.ch)
  if (s.ch === last) return s.stage === 'report'
  if (s.stage === 'result') return s.done > offset(s.ch)
  if (s.stage === 'outro') return s.done === offset(s.ch + 1)
  return s.stage === 'desk' && s.done < offset(s.ch + 1)
}

function validDraft(s) {
  if (s.draft === null) return true
  if (s.stage !== 'desk') return false
  const t = tasks[s.done], v = s.draft
  switch (t?.kind) {
    case 'choice': return integer(v, t.options.length - 1)
    case 'order': return unique(v, t.options.length, n => integer(n, t.options.length - 1))
    case 'pair': return unique(v, 2, id => t.candidates.includes(id) && s.read.includes(id))
    case 'cell': return typeof v === 'string' && /^[A-E][1-5]$/.test(v)
    case 'map': return Array.isArray(v) && v.length === 2 && v.every(n => Number.isInteger(n) && Math.abs(n) <= 2)
    case 'time': return typeof v === 'string' && /^\d{0,2}(:\d{1,2})?$/.test(v)
    default: return false
  }
}

function validGame(s) {
  return s && integer(s.ch, last) && integer(s.done, tasks.length)
    && s.done >= offset(s.ch) && s.done <= offset(s.ch + 1)
    && unique(s.read, files.length, id => typeof id === 'string' && Object.hasOwn(catalog, id) && catalog[id].ch <= s.ch)
    && ((s.page === null && s.stage !== 'desk') || s.read.includes(s.page))
    && unique(s.flips, files.length, id => s.read.includes(id) && catalog[id].back)
    && (s.back === false || (s.back === true && s.flips.includes(s.page)))
    && [null,'sun','rain'].includes(s.weather) && [null,'none','map','voice'].includes(s.attach)
    && validDraft(s)
    && unique(s.bookmarks, files.length, id => s.read.includes(id))
    && tasks.slice(0, s.done).every(t => requirements(t).every(id => s.read.includes(id)))
    && Array.isArray(s.hints) && s.hints.length === tasks.length && s.hints.every(n => integer(n, 3))
    && integer(s.mistakes, 1e8) && integer(s.seconds, 1e10) && integer(s.at, 8e15)
    && typeof s.notes === 'string' && s.notes.length <= 5000 && validStage(s)
}

export function encode(game, collection) {
  return JSON.stringify({ tag, version, game, collection })
}

export function decode(text) {
  if (text.length > 100000) throw new Error('文件过大')
  const data = JSON.parse(text)
  const progress = { draft: null, back: false, weather: null, attach: null, ...data?.game }
  if (data?.tag !== tag || data.version !== version || !validGame(progress)
    || !unique(data.collection, 4, endingKey)) throw new Error('存档版本或内容不符')
  const game = Object.fromEntries(Object.keys(fresh()).map(k => [k, progress[k]]))
  return { game, collection: data.collection }
}

export function readSlot(slot) {
  try {
    const raw = localStorage.getItem(prefix + slot)
    return raw ? decode(raw) : null
  } catch {
    return { error: true }
  }
}

export function writeSlot(slot, game, collection) {
  try {
    localStorage.setItem(prefix + slot, encode({ ...game, at: Date.now() }, collection))
    return true
  } catch { return false }
}

export function download(game, collection) {
  const blob = new Blob([encode(game, collection)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `rain-trace-${Date.now()}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function duration(seconds) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':')
}
