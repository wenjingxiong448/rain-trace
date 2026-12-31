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

  assert.deepEqual(errors, [], `页面报错: ${errors.join('; ')}`)
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, 'v2-station.png') })
  console.log('v2 冒烟检查通过：渲染循环正常，无页面报错')
} finally {
  await browser?.close()
  await server.close()
}
