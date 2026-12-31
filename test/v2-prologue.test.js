import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SAVE_VERSION, createInitialState, normalizeState, serializeState, deserializeRecord,
  fnv1a, hasAllFourFacts, deriveHint, deriveGuidance,
} from '../src/v2/prologue/state.js'

test('序章状态：初始状态合法且校验和可往返', () => {
  const s = createInitialState()
  assert.equal(s.version, SAVE_VERSION)
  const rec = serializeState(s)
  assert.equal(rec.version, SAVE_VERSION)
  const back = deserializeRecord(rec)
  assert.deepEqual(back, s)
})

test('序章状态：校验和不符、版本不符、结构损坏均拒绝', () => {
  const rec = serializeState(createInitialState())
  assert.equal(deserializeRecord({ ...rec, checksum: 'deadbeef' }), null, '校验和不符应拒绝')
  assert.equal(deserializeRecord({ ...rec, version: 99 }), null, '版本不符应拒绝')
  assert.equal(deserializeRecord({ version: SAVE_VERSION, checksum: fnv1a('x'), json: 'x' }), null, '结构损坏应拒绝')
  assert.equal(deserializeRecord(null), null)
})

test('序章状态：归一化裁剪越界数值并合并缺失字段', () => {
  const raw = {
    version: SAVE_VERSION, seq: 3,
    facts: { callCompleted: true, photoTaken: 1 },
    devices: { clips: { a: 'monitor', b: 'bogus' }, knob: 9, radioOn: true },
    player: { x: 99, z: -99, yaw: 1, pitch: 9 },
  }
  const s = normalizeState(raw)
  assert.equal(s.facts.callCompleted, true)
  assert.equal(s.facts.photoTaken, false, '非 true 一律视为未完成')
  assert.equal(s.devices.clips.a, 'monitor')
  assert.equal(s.devices.clips.b, null, '非法接片位置归零')
  assert.equal(s.devices.knob, 1)
  assert.equal(s.player.x, 3.12)
  assert.equal(s.player.z, -1.32)
  assert.equal(s.player.pitch, 1.35)
})

test('序章状态：四证齐全判定与三级提示', () => {
  const s = createInitialState()
  assert.equal(hasAllFourFacts(s), false)
  assert.equal(deriveHint(s, 0).topic, 'call')
  s.facts.callCompleted = true
  assert.equal(deriveHint(s, 2).topic, 'report')
  s.facts.reportInspected = true
  s.facts.photoTaken = true
  assert.equal(deriveHint(s, 1).topic, 'tape')
  s.facts.broadcastHeard = true
  assert.equal(hasAllFourFacts(s), true)
  assert.equal(deriveHint(s, 0).topic, 'photo')
  const g = deriveGuidance(s)
  assert.ok(g.notes.some(n => n.kind === 'guess'), '四证齐后应出现另标的推测条目')
})
