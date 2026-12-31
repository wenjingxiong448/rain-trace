import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { join } from 'node:path'

export async function check(fn) {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
    await page.goto(server.resolvedUrls.local[0])
    await fn(page)
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await server.close()
  }
}

export async function snapshot(page, name) {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.animationName === 'arrive').map(a => a.finished)))
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), `横向溢出: ${name}`)
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) })
}

if (import.meta.main) await check(async page => {
  for (const [width, height] of [[1280, 720], [390, 844]]) {
    await page.setViewportSize({ width, height })
    const river = page.locator('canvas.river')
    await river.waitFor()
    await page.waitForFunction(() => {
      const c = document.querySelector('.river')
      return c.getContext('2d').getImageData(2, 2, 1, 1).data[3] > 0
    })
    const frames = await river.evaluate(async c => {
      const before = c.toDataURL()
      await new Promise(done => setTimeout(done, 250))
      return before !== c.toDataURL()
    })
    assert.ok(frames, '雨景必须动起来')
    await snapshot(page, `cover-${width}`)
  }
})
