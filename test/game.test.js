import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, chapters, files, catalog, fresh, hasMarks, last, marks, matches, offset, requirements, rewind, solve, tasks, verdict } from '../src/game.js'

test('案卷完整，线索在使用前已解锁，答案可由控件表达', () => {
  assert.equal(files.length, Object.keys(catalog).length)
  assert.equal(files.length, 41)
  assert.equal(tasks.length, 18)
  assert.equal(marks.length, 5)
  for (const t of tasks) {
    assert.equal(t.hints.length, 3)
    for (const id of [...requirements(t), ...t.candidates ?? []]) assert.ok(catalog[id].ch <= t.ch, id)
    if (t.kind === 'pair') {
      assert.ok(t.answer.every(id => t.candidates.includes(id)))
      assert.ok(matches(t, [...t.answer].reverse()))
      assert.ok(!matches(t, [t.answer[0], t.answer[0]]))
    }
    if (t.kind === 'choice') assert.ok(t.options[t.answer])
    if (t.kind === 'order') assert.deepEqual([...t.answer].sort(), t.options.map((_, i) => i))
    if (t.kind === 'time') assert.match(t.answer, /^([01]\d|2[0-3]):[0-5]\d$/)
    assert.ok(!matches(t, null))
  }
})

test('空读阻断、答错重试、六卷通关、四结局、回溯', () => {
  let s = fresh()
  for (let ch = 0; ch < last; ch++) {
    assert.equal(s.ch, ch)
    s = advance(s)
    assert.equal(s.done, offset(ch))
    const blocked = { ...s, read: s.read.filter(id => id !== requirements(tasks[s.done])[0]) }
    assert.equal(solve(blocked, tasks[s.done].answer), blocked)
    s.read.push(...chapters[ch].files.slice(1).map(row => row[0]))
    for (const t of chapters[ch].tasks) {
      assert.equal(solve(s, null).mistakes, 1)
      s = solve(s, t.answer)
      assert.equal(s.stage, 'result')
      s = advance(s)
    }
    assert.equal(s.stage, 'outro')
    s = advance(s)
  }
  s = advance(s)
  assert.equal(verdict(s, 'sun', 'none'), 'A')
  assert.equal(verdict(s, 'rain', 'map'), 'B')
  assert.equal(verdict(s, 'rain', 'none'), 'C')
  assert.equal(verdict(s, 'rain', 'voice'), null)
  s.flips = marks.map(f => f.id)
  assert.equal(verdict(s, 'rain', 'voice'), 'D')
  const r = rewind(s, 2)
  assert.equal(r.done, 4)
  assert.equal(hasMarks(r), false)
  assert.equal(r.read.length, 11)
})
