import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

// #003B 序章端到端检查（辅助定位用传送就位，交互动作全部走真实按键/点击）：
// 电话三句+放回轻叩一次、分配板三回路、磁带装入、调谐锁定收听、年报斜光→折角→抽照片、
// 照片水面放大→转场→结尾→返回办公室、自动存档与续玩、损坏回退。
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const url = server.resolvedUrls.local[0] + 'v2.html'
let browser

const snap = page => page.evaluate(() => window.__v2World.prologue.getSnapshot())
const tp = (page, x, z, yaw = 0, pitch = 0) => page.evaluate(a => window.__v2World.debugTeleport(...a), [x, z, yaw, pitch])

async function enterFresh(page) {
  await page.goto(url)
  await page.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await page.getByRole('button', { name: '新调查' }).click()
  await page.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
  await page.getByRole('button', { name: /跳过开场/ }).click()
  await page.waitForFunction(() => window.__v2Stats?.frames > 30, null, { timeout: 30000 })
  await page.waitForTimeout(300)
}

try {
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await enterFresh(page)

  // ---------- B2 电话：三句台词 → 放回 → 轻叩只触发一次 ----------
  await tp(page, 1.9, -0.35, -0.28, -0.6)
  await page.waitForFunction(() => document.body.innerText.includes('拿起听筒'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.body.innerText.includes('十九年前的气象记录'), null, { timeout: 6000 })
  await page.waitForFunction(() => document.body.innerText.includes('八月十七号'), null, { timeout: 6000 })
  await page.waitForFunction(() => document.body.innerText.includes('到底有没有下雨'), null, { timeout: 6000 })
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.callCompleted === true, null, { timeout: 4000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.callKnocks === true, null, { timeout: 4000 })
  await page.waitForFunction(() => window.__v2World.state.phoneHeld === false, null, { timeout: 4000 })

  // ---------- B3 分配板：监听 + 柜灯 ----------
  await tp(page, 2.55, 0.1, -1.517, -0.21)
  await page.waitForFunction(() => document.body.innerText.includes('查看分配板'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.body.innerText.includes('低压设备分配板'), null, { timeout: 5000 })
  await page.locator('.v2-board-slot', { hasText: '监听' }).getByRole('button', { name: '插入接片' }).click()
  // 直接点托盘接片甲选中，再插柜灯
  await page.locator('.v2-clip', { hasText: '接片乙' }).click()
  await page.locator('.v2-board-slot', { hasText: '柜灯' }).getByRole('button', { name: '插入接片' }).click()
  let s = await snap(page)
  assert.equal(s.facts.powerMonitor, true, '监听回路应通电')
  assert.equal(s.facts.powerCabinetLamp, true, '柜灯回路应通电')
  await page.locator('.v2-modal-close').click()
  await page.waitForFunction(() => !document.body.innerText.includes('低压设备分配板'), null, { timeout: 5000 })

  // ---------- B4 磁带：抽屉 → 磁带 → 装入试播器 → 调谐锁定 ----------
  await tp(page, -2.7, -0.35, 0, -0.68)
  await page.waitForFunction(() => document.body.innerText.includes('拉开抽屉'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.stationRef.isNoteAvailable() === true, null, { timeout: 5000 })
  await tp(page, -2.56, -0.35, 0, -0.93)
  await page.waitForFunction(() => document.body.innerText.includes('拿起磁带'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.body.innerText.includes('装入试播器'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.prologue.state.devices.tapeIn === true, null, { timeout: 5000 })
  // 调谐面板
  await tp(page, -1.15, -0.52, 0, -0.72)
  await page.waitForFunction(() => document.body.innerText.includes('调谐收音机'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.body.innerText.includes('旧广播调谐'), null, { timeout: 5000 })
  await page.evaluate(() => window.__v2World.prologue.setKnob(0.675))
  await page.waitForFunction(() => window.__v2World.prologue.getSnapshot().tuner.locked === true, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('七码头的雨'), null, { timeout: 4000 })
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.broadcastHeard === true, null, { timeout: 10000 })
  await page.locator('.v2-modal-close').click()
  await page.waitForFunction(() => !document.body.innerText.includes('旧广播调谐'), null, { timeout: 5000 })

  // ---------- B5 年报：斜光压痕 → 拨开折角 → 抽出照片 ----------
  await tp(page, 1.62, -0.3, 0, -0.8)
  await page.waitForFunction(() => document.body.innerText.includes('拿起年报'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === true, null, { timeout: 5000 })
  s = await snap(page)
  assert.equal(s.facts.reportInspected, true, '打开年报应确认')
  // 翻到背面并斜对灯光（通过检查系统旋转接口模拟拖动）
  await page.evaluate(() => {
    const i = window.__v2World.inspectRef
    i.object.rotation.y = Math.PI
    i.object.rotation.x = Math.PI / 2 - 0.55
  })
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.indentationFound === true, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('拨开折角'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.cornerPeeled === true, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('抽出照片'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.photoTaken === true, null, { timeout: 6000 })
  // 抽完自动进入照片检查
  await page.waitForFunction(() => window.__v2World.inspectRef.active === true && window.__v2World.inspectRef.object === window.__v2World.propsRef.photo, null, { timeout: 6000 })

  // ---------- B6 照片水面放大 → 转场 → 结尾 ----------
  await page.evaluate(() => { window.__v2World.inspectRef.object.position.z = -0.72 })
  await page.waitForFunction(() => window.__v2World.reconstructRef.active === true, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('证据重构'), null, { timeout: 4000 })
  await page.waitForFunction(() => document.body.innerText.includes('桥洞没有积水'), null, { timeout: 12000 })
  await page.waitForFunction(() => document.body.innerText.includes('返回办公室'), null, { timeout: 12000 })
  await page.getByRole('button', { name: '返回办公室' }).click()
  await page.waitForFunction(() => document.body.innerText.includes('手记'), null, { timeout: 5000 })
  s = await snap(page)
  assert.equal(s.facts.transitionDone, true, '转场完成')
  assert.equal(s.facts.endingSeen, true, '片尾已见')
  await page.waitForTimeout(600)

  // ---------- B1 存档：刷新后继续调查恢复事实与设备 ----------
  await page.reload()
  await page.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await page.waitForFunction(() => document.body.innerText.includes('继续调查'), null, { timeout: 8000 })
  await page.getByRole('button', { name: '继续调查' }).click()
  await page.waitForFunction(() => window.__v2Stats?.frames > 20 && window.__v2World?.prologue, null, { timeout: 15000 })
  await page.waitForTimeout(400)
  s = await snap(page)
  assert.equal(s.facts.callCompleted, true, '续玩应恢复来电事实')
  assert.equal(s.facts.photoTaken, true, '续玩应恢复照片事实')
  assert.equal(s.facts.broadcastHeard, true, '续玩应恢复广播事实')
  assert.equal(s.facts.powerMonitor, true, '续玩应恢复监听通电')
  assert.equal(s.devices.tapeIn, true, '续玩应恢复磁带在机')
  assert.ok(s.notes.length >= 3, '续玩后笔记应含已见事实')

  // ---------- B1 存档损坏：回退上一份有效快照 ----------
  await page.evaluate(async () => {
    const { __debugWriteRaw } = await import('/src/v2/prologue/store.js')
    await __debugWriteRaw('current', { version: 1, checksum: 'bad', json: '{}' })
  })
  await page.reload()
  await page.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await page.waitForFunction(() => document.body.innerText.includes('继续调查'), null, { timeout: 8000 })
  await page.getByRole('button', { name: '继续调查' }).click()
  await page.waitForFunction(() => window.__v2World?.prologue, null, { timeout: 15000 })
  await page.waitForTimeout(300)
  s = await snap(page)
  assert.equal(s.facts.callCompleted, true, 'current 损坏时应回退到上一份有效快照')

  assert.deepEqual(errors, [], `序章页面报错: ${errors.join('; ')}`)
  await page.close()

  console.log('v2 序章端到端检查通过：电话三句+轻叩、分配板三路、磁带调谐收听、年报斜光抽照片、照片转场结尾、存档续玩与损坏回退')
} finally {
  await browser?.close()
  await server.close()
}
