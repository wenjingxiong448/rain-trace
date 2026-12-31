import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

// #003A 放行验证：不跳过、不定位时间的自然开场（实时约 26 秒），
// 结束后用真实键盘走位，并确认全程无弃用警告。
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const url = server.resolvedUrls.local[0] + 'v2.html'
let browser
try {
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  const warnings = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') warnings.push(m.text()) })
  await page.goto(url)
  await page.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await page.getByRole('button', { name: /进入旧气象站/ }).click()
  await page.waitForFunction(() => window.__v2World?.introRef?.active === true, null, { timeout: 15000 })
  const started = Date.now()
  // 中途抽样：开场仍在进行且镜头在移动
  await page.waitForTimeout(8000)
  assert.equal(await page.evaluate(() => window.__v2World.introRef.active), true, '8 秒时开场应仍在进行')
  const t1 = await page.evaluate(() => window.__v2World.introRef.time)
  assert.ok(t1 > 6.5 && t1 < 10.5, `8 秒时开场时间应自然推进: ${t1}`)
  // 等到自然结束（不跳过、不定位时间）
  await page.waitForFunction(() => !document.body.innerText.includes('跳过开场'), null, { timeout: 30000 })
  const elapsed = (Date.now() - started) / 1000
  assert.ok(elapsed > 22 && elapsed < 36, `自然开场耗时应在 22–36 秒: ${elapsed.toFixed(1)}s`)
  await page.waitForFunction(() => window.__v2World.controlsRef.paused === false, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('拿起听筒'), null, { timeout: 5000 })
  const land = await page.evaluate(() => window.__v2World.getPos())
  assert.ok(Math.abs(land.x - 2.15) < 0.01 && Math.abs(land.z + 0.4) < 0.01, `自然落位应为电话前: ${JSON.stringify(land)}`)
  // 真实键鼠走位：必要时点击画面锁定，按当前 yaw 精确转向背对书桌方向后 W 前进
  if (!(await page.evaluate(() => !!document.pointerLockElement))) {
    await page.mouse.click(640, 360)
    await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 5000 })
  }
  await page.waitForFunction(() => window.__v2World.controlsRef.locked === true, null, { timeout: 5000 })
  const yawNow = (await page.evaluate(() => window.__v2World.getRot())).yaw
  let delta = Math.PI - yawNow
  delta = Math.atan2(Math.sin(delta), Math.cos(delta))
  await page.evaluate(dx => document.querySelector('.v2-canvas').dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: 0, bubbles: true })), -delta / 0.0022)
  await page.waitForTimeout(150)
  const p0 = await page.evaluate(() => window.__v2World.getPos())
  await page.keyboard.down('w')
  await page.waitForTimeout(700)
  await page.keyboard.up('w')
  const p1 = await page.evaluate(() => window.__v2World.getPos())
  const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z)
  assert.ok(moved > 0.4, `自然开场后真实 W 键应能走位: ${moved.toFixed(2)}m`)
  assert.deepEqual(errors, [], `页面报错: ${errors.join('; ')}`)
  assert.equal(warnings.filter(w => /deprecated|has been removed/i.test(w)).length, 0, `不应有弃用警告: ${warnings.join(' | ')}`)
  console.log(`v2 自然开场与键鼠走位检查通过：自然播完耗时 ${elapsed.toFixed(1)}s，落位一致，W 键走位 ${moved.toFixed(2)}m`)
} finally {
  await browser?.close()
  await server.close()
}
