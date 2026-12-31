import { opening } from './data/opening.js'
import { bridge } from './data/bridge.js'
import { pump } from './data/pump.js'
import { street } from './data/street.js'
import { pier } from './data/pier.js'
import { tomorrow } from './data/tomorrow.js'
import { finalChapter } from './data/ending.js'

export const chapters = [opening, bridge, pump, street, pier, tomorrow, finalChapter]
export const last = chapters.length - 1
export const files = chapters.flatMap((chapter, ch) => chapter.files.map(
  ([id, title, time, author, body, back, mark]) => ({ id, title, time, author, body, back, mark, ch }),
))
export const catalog = Object.fromEntries(files.map(file => [file.id, file]))
export const marks = files.filter(file => file.mark)
export const tasks = chapters.flatMap((c, ch) => c.tasks.map((t, n) => ({ ...t, ch, n })))
export const offset = ch => tasks.filter(t => t.ch < ch).length
export const requirements = t => t.needs ?? t.answer
export const ready = (game, task) => requirements(task).every(id => game.read.includes(id))
export const hasMarks = game => marks.every(f => game.flips.includes(f.id))
export const kinds = { time: '校准时刻', choice: '核对结论', map: '叠合图纸', cell: '定位门牌', order: '复原顺序', pair: '证据互证' }

export function fresh() {
  return { ch: 0, done: 0, stage: 'intro', page: null, read: [], flips: [], bookmarks: [],
    draft: null, back: false, weather: null, attach: null,
    hints: tasks.map(() => 0), mistakes: 0, seconds: 0, notes: '', ending: null, at: Date.now() }
}

export function matches(task, value) {
  if (!Array.isArray(task.answer)) return value === task.answer
  if (!Array.isArray(value) || value.length !== task.answer.length) return false
  return task.kind === 'pair' ? task.answer.every(x => value.includes(x))
    : task.answer.every((x, i) => x === value[i])
}

export function solve(game, value) {
  const task = tasks[game.done]
  if (game.stage !== 'desk' || task?.ch !== game.ch || !ready(game, task)) return game
  if (!matches(task, value)) return { ...game, mistakes: game.mistakes + 1 }
  return { ...game, done: game.done + 1, stage: 'result', draft: null, back: false }
}

export function advance(game) {
  function desk() {
    const list = chapters[game.ch].files
    const next = list.find(([id]) => !game.read.includes(id))
    return { ...game, stage: 'desk', page: (next ?? list[0])[0], read: next ? [...game.read, next[0]] : game.read }
  }
  switch (game.stage) {
    case 'intro': return game.ch === last ? { ...game, stage: 'report' } : desk()
    case 'result': return tasks[game.done]?.ch === game.ch ? desk() : { ...game, stage: 'outro' }
    case 'outro': return { ...game, stage: 'intro', ch: game.ch + 1 }
    default: return game
  }
}

export function rewind(game, ch) {
  if (!Number.isInteger(ch) || ch < 0 || ch > game.ch) return game
  const keep = id => catalog[id].ch < ch
  return { ...game, ch, done: offset(ch), stage: 'intro', ending: null, page: null,
    draft: null, back: false, weather: null, attach: null,
    read: game.read.filter(keep), flips: game.flips.filter(keep), bookmarks: game.bookmarks.filter(keep),
    hints: game.hints.map((n, i) => i < offset(ch) ? n : 0) }
}

export function verdict(game, weather, attach) {
  if (game.stage !== 'report' || !['sun','rain'].includes(weather) || !['none','map','voice'].includes(attach)) return null
  if (attach === 'voice' && !hasMarks(game)) return null
  if (weather === 'sun') return 'A'
  return { none: 'C', map: 'B', voice: 'D' }[attach]
}
