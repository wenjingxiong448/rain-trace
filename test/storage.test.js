import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, chapters, fresh, last, solve, tasks } from '../src/game.js'
import { decode, duration, encode } from '../src/storage.js'

test('逐步序列化和加载，包括章节中间、终章、批注、收藏', () => {
  const save = s => {
    const copy = decode(encode(s, ['C','A']))
    assert.deepEqual(copy, { game: s, collection: ['C','A'] })
    return copy.game
  }
  let s = save({ ...fresh(), notes: '绿皮簿\n旧地图', seconds: 4322 })
  assert.equal(duration(s.seconds), '01:12:02')
  while (s.ch < last) {
    s = save(advance(s))
    s.read.push(...chapters[s.ch].files.slice(1).map(f => f[0]))
    while (s.stage === 'desk') s = save(advance(save(solve(s, tasks[s.done].answer))))
    s = save(advance(s))
  }
  s = save(advance(s))
  save({ ...s, ending: 'A', stage: 'ending' })
})

test('拒绝损坏、越章、版本错误和缺证的存档', () => {
  for (const change of [ { done: 1, stage: 'result' }, { ch: 8 }, { ch: 1 }, { read: ['sign'] },
    { read: ['north','north'] }, { flips: ['handover'] }, { hints: [] }, { notes: {} }, { seconds: -1 },
    { stage: 'report' }, { stage: 'ending', ending: 'D' }, { stage: 'desk', done: 42 } ]) {
    assert.throws(() => decode(encode({ ...fresh(), ...change }, [])))
  }
  assert.throws(() => decode(encode(fresh(), ['not-a-key'])))
  assert.throws(() => decode(encode(fresh(), []).replace('"version":1', '"version":2')))
  assert.throws(() => decode('{'))
})
