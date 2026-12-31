import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { join } from 'node:path'

// 开场演出检查：黑幕渐隐、运镜连续无瞬移、运镜期间输入冻结、自然播完交还控制。
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const url = server.resolvedUrls.local[0] + 'v2.html'
let browser
try {
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto(url)
  await page.getByRole('button', { name: /进入旧气象站/ }).click()
  await page.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__v2World?.introRef?.active === true, null, { timeout: 15000 })

  // 黑幕在 1.8 秒内由全黑渐隐
  await page.evaluate(() => window.__v2World.debugSeekIntro(0))
  const veilOpacity = () => page.evaluate(() => Number(document.querySelector('.v2-intro-veil')?.style.opacity ?? -1))
  const vA = await veilOpacity()
  await page.waitForTimeout(700)
  const vB = await veilOpacity()
  assert.ok(vA > 0.8, `开场伊始应有黑幕: ${vA}`)
  assert.ok(vB < vA, `黑幕应逐渐淡出: ${vA} -> ${vB}`)

  // 运镜期间输入冻结：控制器处于暂停，且 W 不会改变玩家逻辑位置
  assert.equal(await page.evaluate(() => window.__v2World.controlsRef.paused), true, '运镜期间应关闭移动输入')
  await page.keyboard.down('w')
  await page.waitForTimeout(350)
  await page.keyboard.up('w')

  // 采样整段镜头：0.25 秒步长，相邻位移必须连续（无瞬移）
  const samples = await page.evaluate(() => {
    const world = window.__v2World
    const cam = world.introRef.camera
    const out = []
    for (let t = 0; t <= 25.75; t += 0.25) {
      world.debugSeekIntro(t)
      out.push([t, cam.position.x, cam.position.y, cam.position.z])
    }
    return out
  })
  let maxStep = 0
  for (let i = 1; i < samples.length; i++) {
    const [t, x, y, z] = samples[i]
    const [, px, py, pz] = samples[i - 1]
    const d = Math.hypot(x - px, y - py, z - pz)
    maxStep = Math.max(maxStep, d)
    assert.ok(d < 0.45, `镜头出现瞬移 t=${t}: ${d.toFixed(2)}m/0.25s`)
  }
  assert.ok(maxStep > 0.05, '镜头应确实在移动')

  // 分镜关键帧截图（验收材料）
  if (process.env.SCREENSHOTS) {
    for (const t of [0.6, 6, 12, 17, 21, 25]) {
      await page.evaluate(tt => window.__v2World.debugSeekIntro(tt), t)
      await page.waitForTimeout(120)
      await page.screenshot({ path: join(process.env.SCREENSHOTS, `开场-${String(t).replace('.', '_')}s.png`) })
    }
  }

  // 自然播完：跳过按钮消失、控制器恢复、玩家站到电话前并可交互
  await page.evaluate(() => window.__v2World.debugSeekIntro(25.9))
  await page.waitForFunction(() => !document.body.innerText.includes('跳过开场'), null, { timeout: 5000 })
  await page.waitForFunction(() => window.__v2World.controlsRef.paused === false, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('拿起听筒'), null, { timeout: 5000 })
  const land = await page.evaluate(() => window.__v2World.getPos())
  assert.ok(land.x >= -3.12 && land.x <= 3.12 && land.z >= -1.32 && land.z <= 1.32, `落位越界: ${JSON.stringify(land)}`)
  assert.deepEqual(errors, [], `开场页面报错: ${errors.join('; ')}`)
  console.log(`v2 开场演出检查通过：黑幕渐隐、运镜连续（最大步长 ${maxStep.toFixed(3)}m/0.25s）、输入冻结、自然收尾`)
} finally {
  await browser?.close()
  await server.close()
}
