import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeBox, circleHitsBox, resolveCircle } from '../src/v2/engine/collision.js'
import { normalizeSettings, QUALITY, QUALITY_ORDER } from '../src/v2/engine/quality.js'

test('圆形碰撞：贴着盒子外侧被推出', () => {
  const box = makeBox(0, 0, 1, 1)
  const next = resolveCircle(1.2, 0.1, 0.3, [box])
  assert.equal(circleHitsBox(next.x, next.z, 0.3, box), false)
})

test('圆形碰撞：陷入盒子内部沿最浅方向弹出', () => {
  const box = makeBox(0, 0, 2, 2)
  // 弹出距离超过单帧限速时，游戏内会逐帧推出；这里放大限速验证弹出方向。
  const next = resolveCircle(1.9, 0, 0.3, [box], 1)
  // 贴面静止时边界距离存在浮点抖动，用略小的半径确认已脱离盒体。
  assert.equal(circleHitsBox(next.x, next.z, 0.25, box), false)
  assert.equal(next.x, 2.3)
})

test('圆形碰撞：单帧推挤位移受限，不会瞬移', () => {
  const box = makeBox(0, 0, 1, 1)
  const next = resolveCircle(0, 0, 0.3, [box], 0.1)
  assert.ok(Math.hypot(next.x, next.z) <= 0.1 + 1e-6)
})

test('设置归一化：非法档位回退默认，数值越界裁剪', () => {
  assert.equal(normalizeSettings({ quality: 'ultra' }).quality, 'medium')
  const clamped = normalizeSettings({ quality: 'high', sensitivity: 9, volume: -3, lightning: false, motion: 'fast' })
  assert.equal(clamped.sensitivity, 2)
  assert.equal(clamped.volume, 0)
  assert.equal(clamped.lightning, false, '显式 false 应关闭闪电')
  assert.equal(clamped.motion, 'full', '未知动效档应回退标准')
  assert.deepEqual(
    normalizeSettings({ quality: 'low', motion: 'reduced' }),
    { quality: 'low', sensitivity: 1, volume: 0.7, lightning: true, motion: 'reduced', assist: false },
  )
  assert.deepEqual(normalizeSettings(null), { quality: 'medium', sensitivity: 1, volume: 0.7, lightning: true, motion: 'full', assist: false })
})

test('画质档位字段完整', () => {
  for (const key of QUALITY_ORDER) {
    const preset = QUALITY[key]
    assert.ok(preset.pixelRatio > 0)
    assert.ok(preset.rainCount >= 600)
    assert.ok(preset.shadowMap >= 512)
    assert.ok(preset.fogDensity > 0)
  }
})
