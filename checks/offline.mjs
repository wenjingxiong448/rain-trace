import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })
try {
  const page = await browser.newPage({ offline: true })
  const errors = []
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) })
  await page.goto(pathToFileURL(process.argv[2] || 'dist/rain-trace.html').href)
  const click = name => page.getByRole('button', { name, exact: true }).click()
  await click('开始调查')
  await click('打开档案箱')
  await click('查阅北坡逐时表')
  await page.reload()
  await click('继续调查')
  assert.equal(await page.locator('.folio h2').textContent(), '北坡逐时表')
  await page.evaluate(() => document.fonts.ready)
  assert.ok(await page.evaluate(() => document.fonts.check('24px "Ma Shan Zheng"', '雨痕簿')))
  assert.deepEqual(errors, [])
  console.log('离线启动、阅读、字体与刷新续玩通过')
} finally {
  await browser.close()
}
