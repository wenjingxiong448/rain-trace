import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { join } from 'node:path'

// #003A A2：触屏输入隔离（检查物件不带动玩家视角）与竖/横屏布局不重叠回归。
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const url = server.resolvedUrls.local[0] + 'v2.html'
let browser

const touch = (id, x, y) => `new Touch({ identifier: ${id}, target: canvas, clientX: ${x}, clientY: ${y} })`

async function dispatchTouch(page, type, id, x, y, end = false) {
  await page.evaluate(({ type, id, x, y, end }) => {
    const canvas = document.querySelector('.v2-canvas')
    const t = new Touch({ identifier: id, target: canvas, clientX: x, clientY: y })
    canvas.dispatchEvent(new TouchEvent(type, {
      touches: end ? [] : [t],
      changedTouches: [t],
      bubbles: true,
      cancelable: true,
    }))
  }, { type, id, x, y, end })
}

const box = (page, selector) => page.evaluate(sel => {
  const el = document.querySelector(sel)
  if (!el) return null
  const b = el.getBoundingClientRect()
  return { x: b.x, y: b.y, w: b.width, h: b.height }
}, selector)

const overlap = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)

const pose = page => page.evaluate(() => ({ ...window.__v2World.getPos(), ...window.__v2World.getRot() }))

try {
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })

  // ---------- 竖屏 390×844：检查模式触控旋转不得带动玩家视角 ----------
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(url)
  await page.getByRole('button', { name: /进入旧气象站/ }).tap()
  await page.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
  await page.getByRole('button', { name: /跳过开场/ }).tap()
  await page.waitForFunction(() => window.__v2Stats?.frames > 30, null, { timeout: 30000 })
  await page.evaluate(() => window.__v2World.debugTeleport(1.62, -0.3, 0, -0.8))
  await page.waitForFunction(() => document.body.innerText.includes('拿起年报'), null, { timeout: 5000 })
  await page.locator('.v2-interact-btn').tap()
  await page.waitForFunction(() => window.__v2World.inspectRef.active === true, null, { timeout: 5000 })
  await page.waitForTimeout(250)

  const before = await pose(page)
  const rotBefore = await page.evaluate(() => window.__v2World.inspectRef.object.rotation.y)
  // 纸张右半侧向左滑动（与验收截图 05→06 同一手法）
  await dispatchTouch(page, 'touchstart', 1, 332, 400)
  await dispatchTouch(page, 'touchmove', 1, 240, 410)
  await dispatchTouch(page, 'touchmove', 1, 100, 422)
  await page.waitForTimeout(120)
  const afterDrag = await pose(page)
  const rotAfter = await page.evaluate(() => window.__v2World.inspectRef.object.rotation.y)
  assert.ok(Math.abs(rotAfter - rotBefore) > 0.5, `触控拖动应旋转物件: ${rotBefore} -> ${rotAfter}`)
  assert.equal(afterDrag.yaw, before.yaw, '检查模式触控拖动不得改变玩家水平视角')
  assert.equal(afterDrag.pitch, before.pitch, '检查模式触控拖动不得改变玩家俯仰')
  await dispatchTouch(page, 'touchend', 1, 100, 422, true)

  // touchcancel 后残留输入应清空：取消后再移动不得继续旋转
  await dispatchTouch(page, 'touchstart', 2, 300, 420)
  await dispatchTouch(page, 'touchcancel', 2, 300, 420, true)
  const rotCancel = await page.evaluate(() => window.__v2World.inspectRef.object.rotation.y)
  await dispatchTouch(page, 'touchmove', 2, 120, 420)
  await page.waitForTimeout(80)
  assert.equal(await page.evaluate(() => window.__v2World.inspectRef.object.rotation.y), rotCancel, 'touchcancel 后不应残留拖动')

  // 竖屏检查界面：标题与放回按钮不重叠且在屏内
  const bar = await box(page, '.v2-inspect-bar')
  const back = await box(page, '.v2-inspect-back')
  assert.ok(bar && back, '检查界面元素应存在')
  assert.ok(!overlap(bar, back), `竖屏检查标题与放回按钮重叠: ${JSON.stringify({ bar, back })}`)
  assert.ok(back.y + back.h <= 844 + 1, '放回按钮应在屏内')
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, '003A-竖屏检查界面.png') })

  // 点按「放回原处」后：玩家位置与朝向不变，准星仍对原物
  await page.locator('.v2-inspect-back').tap()
  await page.waitForFunction(() => window.__v2World.inspectRef.active === false, null, { timeout: 5000 })
  const afterClose = await pose(page)
  assert.equal(afterClose.x, before.x)
  assert.equal(afterClose.z, before.z)
  assert.equal(afterClose.yaw, before.yaw, '放回后玩家水平视角应保持不变')
  assert.equal(afterClose.pitch, before.pitch, '放回后玩家俯仰应保持不变')
  await page.waitForFunction(() => document.body.innerText.includes('拿起年报'), null, { timeout: 5000 })
  assert.deepEqual(errors, [], `竖屏触控页面报错: ${errors.join('; ')}`)
  await page.close()

  // ---------- 横屏 844×390：菜单/字幕/暂停不重叠可触达 ----------
  const land = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })
  const lerrors = []
  land.on('pageerror', e => lerrors.push(e.message))
  await land.goto(url)
  await land.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  const timeBox = await box(land, '.v2-title-time')
  const actionsBox = await box(land, '.v2-title-actions')
  const enterBox = await box(land, '.v2-enter')
  const subBox = await box(land, '.v2-title-sub')
  assert.ok(timeBox && actionsBox && enterBox && subBox, '横屏主菜单元素应存在')
  assert.ok(!overlap(timeBox, actionsBox), `横屏主菜单时间文案与按钮重叠: ${JSON.stringify({ timeBox, actionsBox })}`)
  assert.ok(!overlap(subBox, timeBox), '横屏主菜单副标题与时间文案重叠')
  assert.ok(enterBox.y + enterBox.h <= 390 + 1, '进入按钮应在横屏视口内')
  const footVisible = await land.evaluate(() => {
    const el = document.querySelector('.v2-title-foot')
    return !!el && getComputedStyle(el).display !== 'none'
  })
  assert.equal(footVisible, false, '横屏矮视口下底部提示应隐藏，避免与按钮重叠')
  if (process.env.SCREENSHOTS) await land.screenshot({ path: join(process.env.SCREENSHOTS, '003A-横屏主菜单.png') })

  await land.getByRole('button', { name: /进入旧气象站/ }).tap()
  await land.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
  await land.getByRole('button', { name: /跳过开场/ }).tap()
  await land.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  // 暂停面板：继续按钮在视口内且可点
  await land.locator('.v2-pause-btn').tap()
  await land.getByText('调查暂停').waitFor({ timeout: 5000 })
  const resumeBox = await box(land, '.v2-primary')
  assert.ok(resumeBox && resumeBox.y + resumeBox.h <= 390 + 1, '横屏暂停面板继续按钮应在视口内')
  if (process.env.SCREENSHOTS) await land.screenshot({ path: join(process.env.SCREENSHOTS, '003A-横屏暂停.png') })
  await land.getByRole('button', { name: '继续调查' }).tap()
  await land.waitForFunction(() => !document.body.innerText.includes('调查暂停'), null, { timeout: 5000 })
  // 字幕与提示条不重叠
  await land.evaluate(() => window.__v2World.debugTeleport(-1.15, -0.52, 0, -0.72))
  await land.waitForFunction(() => document.body.innerText.includes('打开收音机'), null, { timeout: 5000 })
  await land.locator('.v2-interact-btn').tap()
  await land.waitForFunction(() => document.body.innerText.includes('暴雨广播'), null, { timeout: 5000 })
  const promptBox = await box(land, '.v2-prompt')
  const captionBox = await box(land, '.v2-caption')
  assert.ok(promptBox && captionBox, '提示与字幕应同时存在')
  assert.ok(!overlap(promptBox, captionBox), `横屏提示与字幕重叠: ${JSON.stringify({ promptBox, captionBox })}`)
  assert.ok(captionBox.y + captionBox.h <= 390 + 1, '字幕应在横屏视口内')
  if (process.env.SCREENSHOTS) await land.screenshot({ path: join(process.env.SCREENSHOTS, '003A-横屏字幕.png') })
  assert.deepEqual(lerrors, [], `横屏页面报错: ${lerrors.join('; ')}`)
  await land.close()

  console.log('v2 触控隔离与竖/横屏布局检查通过')
} finally {
  await browser?.close()
  await server.close()
}
