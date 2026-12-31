import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

// #003C 路线一（桌面，无传送）：菜单「新调查」→ 自然开场（不跳过）→ 接电话/放回 →
// 走到分配板接监听+柜灯 → 走到档案柜开抽屉拿磁带装试播器 → 走到收音机调谐锁定听完 →
// 走到桌前拿起年报拖拽翻面斜光找压痕 → 拨开折角抽出照片 → 滚轮放大水面 → 转场 → 片尾 → 返回办公室。
// 全程仅真实键鼠事件与界面点击，不调用 debugTeleport / 不直接写状态 / 不改时间。
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const url = server.resolvedUrls.local[0] + 'v2.html'
const SENS = 0.0022
let browser

const pose = page => page.evaluate(() => ({ ...window.__v2World.getPos(), ...window.__v2World.getRot() }))
const has = (page, text) => page.evaluate(t => document.body.innerText.includes(t), text)
async function look(page, dx, dy) {
  await page.evaluate(({ dx, dy }) => {
    document.querySelector('.v2-canvas').dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy, bubbles: true }))
  }, { dx, dy })
}
async function steerWalk(page, tx, tz, stopDist) {
  for (let i = 0; i < 80; i++) {
    const { x, z, yaw } = await pose(page)
    const dx = tx - x
    const dz = tz - z
    if (Math.hypot(dx, dz) <= stopDist) return
    const want = Math.atan2(-dx, -dz)
    const err = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw))
    if (Math.abs(err) > 0.04) await look(page, -err / SENS, 0)
    await page.keyboard.down('w')
    await page.waitForTimeout(150)
    await page.keyboard.up('w')
  }
  assert.fail(`未能走到 (${tx}, ${tz})`)
}
async function aim(page, tx, ty, tz) {
  for (let i = 0; i < 14; i++) {
    const { x, z, yaw, pitch } = await pose(page)
    const dx = tx - x
    const dz = tz - z
    const wantYaw = Math.atan2(-dx, -dz)
    const wantPitch = Math.atan2(ty - 1.62, Math.hypot(dx, dz))
    const ey = Math.atan2(Math.sin(wantYaw - yaw), Math.cos(wantYaw - yaw))
    const ep = wantPitch - pitch
    if (Math.abs(ey) < 0.015 && Math.abs(ep) < 0.015) return
    await look(page, -ey / SENS, -ep / SENS)
    await page.waitForTimeout(70)
  }
}
async function waitText(page, text, timeout = 6000) {
  await page.waitForFunction(t => document.body.innerText.includes(t), text, { timeout })
}

try {
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(url)
  await page.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  // 新调查 → 自然开场（不跳过、不定位时间）
  await page.getByRole('button', { name: '新调查' }).click()
  await page.waitForFunction(() => window.__v2World?.introRef?.active === true, null, { timeout: 15000 })
  const t0 = Date.now()
  await page.waitForFunction(() => !document.body.innerText.includes('跳过开场'), null, { timeout: 35000 })
  const introSec = (Date.now() - t0) / 1000
  assert.ok(introSec > 22 && introSec < 36, `自然开场时长异常: ${introSec}`)
  await waitText(page, '拿起听筒')
  // 接电话 → 三句 → 放回 → 轻叩
  await page.keyboard.press('e')
  await waitText(page, '十九年前的气象记录')
  await waitText(page, '八月十七号', 7000)
  await waitText(page, '到底有没有下雨', 7000)
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.callCompleted === true, null, { timeout: 4000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.callKnocks === true, null, { timeout: 4000 })
  await page.waitForTimeout(400)
  // 锁定视角（跳过开场按钮的点击手势未发生：自然播完，需要点一次画面）
  if (!(await page.evaluate(() => !!document.pointerLockElement))) {
    await page.mouse.click(640, 360)
    await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 5000 })
  }
  await page.waitForFunction(() => window.__v2World.controlsRef.locked === true, null, { timeout: 5000 })
  // 分配板
  await steerWalk(page, 2.55, 0.1, 0.22)
  await aim(page, 3.478, 1.42, 0.05)
  await waitText(page, '查看分配板')
  await page.keyboard.press('e')
  await waitText(page, '低压设备分配板')
  await page.locator('.v2-board-slot', { hasText: '监听' }).getByRole('button', { name: '插入接片' }).click()
  await page.locator('.v2-clip', { hasText: '接片乙' }).click()
  await page.locator('.v2-board-slot', { hasText: '柜灯' }).getByRole('button', { name: '插入接片' }).click()
  await page.locator('.v2-modal-close').click()
  await page.waitForFunction(() => !document.body.innerText.includes('低压设备分配板'), null, { timeout: 5000 })
  // 档案柜：开抽屉 → 拿磁带 → 装试播器
  await steerWalk(page, -2.7, -0.35, 0.28)
  await aim(page, -2.7, 1.11, -0.985)
  await waitText(page, '拉开抽屉')
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.stationRef.isNoteAvailable() === true, null, { timeout: 5000 })
  await steerWalk(page, -2.56, -0.35, 0.1)
  await aim(page, -2.56, 0.985, -0.82)
  await waitText(page, '拿起磁带')
  await page.keyboard.press('e')
  await waitText(page, '装入试播器')
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.prologue.state.devices.tapeIn === true, null, { timeout: 5000 })
  await page.waitForFunction(() => window.__v2World.inspectRef.active === false, null, { timeout: 5000 })
  // 收音机调谐：点细调直到锁定，听完《沿江走》
  await steerWalk(page, -1.15, -0.52, 0.2)
  await aim(page, -1.2, 0.78, -1.25)
  await waitText(page, '调谐收音机')
  await page.keyboard.press('e')
  await waitText(page, '旧广播调谐')
  const fine = page.getByRole('button', { name: /细调 ▶/ })
  for (let i = 0; i < 60; i++) {
    if (await page.evaluate(() => window.__v2World.prologue.getSnapshot().tuner.locked)) break
    await fine.click()
  }
  await page.waitForFunction(() => window.__v2World.prologue.getSnapshot().tuner.locked === true, null, { timeout: 5000 })
  await waitText(page, '七码头的雨', 5000)
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.broadcastHeard === true, null, { timeout: 11000 })
  await page.getByRole('button', { name: '关掉收音机' }).click()
  await page.waitForFunction(() => !document.body.innerText.includes('旧广播调谐'), null, { timeout: 5000 })
  // 年报：真实拖拽翻到背面并斜对灯光
  await steerWalk(page, 1.62, 0.2, 0.16)
  await aim(page, 1.62, 0.86, -1.02)
  await waitText(page, '拿起年报')
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === true, null, { timeout: 5000 })
  await page.mouse.move(400, 360)
  await page.mouse.down()
  await page.mouse.move(880, 360, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(150)
  await page.mouse.move(880, 300)
  await page.mouse.down()
  await page.mouse.move(880, 430, { steps: 8 })
  await page.mouse.up()
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.indentationFound === true, null, { timeout: 5000 })
  await waitText(page, '拨开折角')
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.cornerPeeled === true, null, { timeout: 5000 })
  await waitText(page, '抽出照片')
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.prologue.state.facts.photoTaken === true, null, { timeout: 7000 })
  await page.waitForFunction(() => window.__v2World.inspectRef.active === true && window.__v2World.inspectRef.object === window.__v2World.propsRef.photo, null, { timeout: 6000 })
  // 放大水面（真实滚轮）→ 转场 → 片尾
  await page.mouse.move(640, 360)
  await page.mouse.wheel(0, -220)
  await page.waitForTimeout(120)
  await page.mouse.wheel(0, -220)
  await page.waitForFunction(() => window.__v2World.reconstructRef.active === true, null, { timeout: 6000 })
  await waitText(page, '证据重构', 4000)
  await waitText(page, '桥洞没有积水', 13000)
  await page.getByRole('button', { name: '返回办公室' }).waitFor({ timeout: 13000 })
  await page.getByRole('button', { name: '返回办公室' }).click()
  await waitText(page, '手记', 5000)
  const s = await page.evaluate(() => window.__v2World.prologue.getSnapshot())
  assert.equal(s.facts.callCompleted && s.facts.broadcastHeard && s.facts.photoTaken && s.facts.transitionDone, true, '路线一应完成四证与转场')
  assert.deepEqual(errors, [], `页面报错: ${errors.join('; ')}`)
  console.log(`v2 路线一（桌面无传送完整流程）通过：自然开场 ${introSec.toFixed(1)}s → 电话/分配板/磁带调谐/年报抽照片/转场/片尾`)
} finally {
  await browser?.close()
  await server.close()
}
