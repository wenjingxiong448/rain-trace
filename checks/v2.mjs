import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { join } from 'node:path'

// 2.0 冒烟检查：进入旧气象站后渲染循环必须持续出帧，且页面无报错。
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto(server.resolvedUrls.local[0] + 'v2.html')

  await page.getByRole('button', { name: /进入旧气象站/ }).click()
  await page.waitForFunction(() => window.__v2Stats?.frames > 30, null, { timeout: 30000 })

  // 雨幕必须动起来
  const rainMoved = await page.evaluate(async () => {
    const rain = window.__v2World?.rainRef
    if (!rain) return false
    const before = rain.drops[0].y
    await new Promise(done => setTimeout(done, 300))
    return before !== rain.drops[0].y
  })
  assert.ok(rainMoved, '雨滴必须动起来')

  // 按 W 应朝窗户方向移动（-z）
  const z0 = await page.evaluate(() => window.__v2World.getPos().z)
  await page.keyboard.down('w')
  await page.waitForTimeout(600)
  await page.keyboard.up('w')
  const z1 = await page.evaluate(() => window.__v2World.getPos().z)
  assert.ok(z1 < z0 - 0.2, `W 键应前进: ${z0} -> ${z1}`)

  // 走近台灯应出现提示，按 E 可关灯
  await page.evaluate(() => window.__v2World.debugTeleport(1.06, -0.55, 0, -0.57))
  await page.waitForFunction(() => document.body.innerText.includes('台灯'), null, { timeout: 5000 })
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, 'v2-interact.png') })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.state.lampOn === false, null, { timeout: 5000 })

  // 档案柜抽屉可拉开
  await page.evaluate(() => window.__v2World.debugTeleport(-2.7, -0.35, 0, -0.68))
  await page.waitForFunction(() => document.body.innerText.includes('拉开抽屉'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.state.drawerOpen === true, null, { timeout: 5000 })

  // 翻看年报应打开手记遮罩
  await page.evaluate(() => window.__v2World.debugTeleport(1.62, -0.3, 0, -0.8))
  await page.waitForFunction(() => document.body.innerText.includes('翻看气象年报'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.body.innerText.includes('降水量：0.0 毫米'), null, { timeout: 5000 })
  await page.getByRole('button', { name: '放回原处' }).click()

  // Esc 暂停应冻结渲染，继续后恢复出帧
  await page.keyboard.press('Escape')
  await page.getByText('调查暂停').waitFor({ timeout: 5000 })
  const frozen = await page.evaluate(() => window.__v2Stats.frames)
  await page.waitForTimeout(450)
  assert.equal(await page.evaluate(() => window.__v2Stats.frames), frozen, '暂停时渲染应冻结')
  await page.getByRole('button', { name: '继续调查' }).click()
  await page.waitForFunction(f => window.__v2Stats.frames > f + 10, frozen, { timeout: 5000 })

  assert.deepEqual(errors, [], `页面报错: ${errors.join('; ')}`)
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, 'v2-station.png') })
  console.log('v2 冒烟检查通过：渲染循环正常，无页面报错')
} finally {
  await browser?.close()
  await server.close()
}
