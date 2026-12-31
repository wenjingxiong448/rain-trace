import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

// #003A A3：暂停/声音/恢复回归——
// 探索暂停后切画质改音量不发声；字幕随暂停冻结；片头/检查失焦暂停并恢复原状态；
// 开场 Esc 暂停、空格/按钮跳过互不冲突；Esc 优先退出检查。
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const url = server.resolvedUrls.local[0] + 'v2.html'
let browser

const outGain = page => page.evaluate(() => window.__v2World.audioRef.getOutputGain())
const ctxState = page => page.evaluate(() => window.__v2World.audioRef.ctx?.state || 'none')

async function enterAndSkip(page) {
  await page.getByRole('button', { name: /进入旧气象站/ }).click()
  await page.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
  await page.getByRole('button', { name: /跳过开场/ }).click()
  await page.waitForFunction(() => window.__v2Stats?.frames > 30, null, { timeout: 30000 })
}

try {
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })

  // ---------- 1. 探索暂停：切画质/改音量不发声；字幕冻结 ----------
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(url)
  await page.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await enterAndSkip(page)
  // 真实交互触发一条字幕（关台灯）
  await page.evaluate(() => window.__v2World.debugTeleport(1.06, -0.55, 0, -0.57))
  await page.waitForFunction(() => document.body.innerText.includes('关掉台灯'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.body.innerText.includes('房间暗了下来'), null, { timeout: 5000 })
  await page.keyboard.press('e') // 再开灯，字幕换成另一句
  await page.waitForFunction(() => document.body.innerText.includes('暖黄的光又罩住了桌面'), null, { timeout: 5000 })

  await page.keyboard.press('Escape')
  await page.getByText('调查暂停').waitFor({ timeout: 5000 })
  await page.waitForTimeout(350)
  assert.equal(await ctxState(page), 'running', '暂停时音频上下文保持运行但输出静音')
  const gainPaused = await outGain(page)
  assert.ok(gainPaused < 0.01, `暂停时输出增益应为 0: ${gainPaused}`)

  // 暂停中切画质：帧数冻结、输出仍为 0
  const frozen = await page.evaluate(() => window.__v2Stats.frames)
  await page.getByRole('button', { name: /^[低中高]$/ }).click()
  await page.waitForTimeout(450)
  assert.equal(await page.evaluate(() => window.__v2Stats.frames), frozen, '暂停中渲染应冻结')
  assert.ok(await outGain(page) < 0.01, '暂停中切画质不得恢复声音')
  // 暂停中改音量：输出仍为 0
  await page.evaluate(() => {
    const input = document.querySelectorAll('.v2-setting input[type=range]')[1]
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '0.95')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await page.waitForTimeout(350)
  assert.ok(await outGain(page) < 0.01, '暂停中改音量不得恢复声音')
  // 字幕随暂停冻结：等 4.6 秒（超过 4.2 秒字幕时长）仍应显示
  await page.waitForTimeout(4600)
  assert.ok(await page.evaluate(() => document.body.innerText.includes('暖黄的光又罩住了桌面')), '暂停期间字幕不应消失')
  // 明确继续：恢复原状态，声音恢复、字幕在剩余时间内消失
  await page.getByRole('button', { name: '继续调查' }).click()
  await page.waitForFunction(f => window.__v2Stats.frames > f + 10, frozen, { timeout: 5000 })
  await page.waitForTimeout(300)
  assert.ok(await outGain(page) > 0.3, '继续后声音应恢复')
  // 恢复后按剩余时间继续显示：1.2 秒时仍在，6 秒内自然消失
  await page.waitForTimeout(1200)
  assert.ok(await page.evaluate(() => document.body.innerText.includes('暖黄的光又罩住了桌面')), '恢复后字幕应按剩余时间继续显示')
  await page.waitForFunction(() => !document.body.innerText.includes('暖黄的光又罩住了桌面'), null, { timeout: 6000 })
  assert.deepEqual(errors, [], `暂停用例页面报错: ${errors.join('; ')}`)
  await page.close()

  // ---------- 2. 片头：失焦暂停冻结时刻，恢复继续；Esc 暂停与跳过互不冲突 ----------
  const intro = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const ierrors = []
  intro.on('pageerror', e => ierrors.push(e.message))
  await intro.goto(url)
  await intro.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await intro.getByRole('button', { name: /进入旧气象站/ }).click()
  await intro.waitForFunction(() => window.__v2World?.introRef?.active === true, null, { timeout: 15000 })
  await intro.waitForTimeout(400)
  // Esc 在开场中应暂停而不是跳过
  await intro.keyboard.press('Escape')
  await intro.getByText('调查暂停').waitFor({ timeout: 5000 })
  assert.equal(await intro.evaluate(() => window.__v2World.introRef.active), true, 'Esc 应暂停开场而不是跳过')
  const tPaused = await intro.evaluate(() => window.__v2World.introRef.time)
  const framesPaused = await intro.evaluate(() => window.__v2Stats.frames)
  await intro.waitForTimeout(600)
  assert.equal(await intro.evaluate(() => window.__v2World.introRef.time), tPaused, '暂停时开场时刻应冻结')
  assert.equal(await intro.evaluate(() => window.__v2Stats.frames), framesPaused, '暂停时开场帧应冻结')
  assert.ok(await outGain(intro) < 0.01, '开场暂停时输出静音')
  await intro.getByRole('button', { name: '继续调查' }).click()
  await intro.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 5000 })
  await intro.waitForTimeout(500)
  const tResumed = await intro.evaluate(() => window.__v2World.introRef.time)
  assert.ok(tResumed > tPaused && tResumed < tPaused + 2, `恢复后应从暂停时刻继续: ${tPaused} -> ${tResumed}`)
  // 失焦同样暂停开场
  await intro.evaluate(() => window.dispatchEvent(new Event('blur')))
  await intro.getByText('调查暂停').waitFor({ timeout: 5000 })
  assert.equal(await intro.evaluate(() => window.__v2World.introRef.active), true, '失焦暂停不应结束开场')
  await intro.getByRole('button', { name: '继续调查' }).click()
  await intro.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 5000 })
  // 暂停后再跳过：正常进入探索
  await intro.getByRole('button', { name: /跳过开场/ }).click()
  await intro.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  assert.equal(await intro.evaluate(() => window.__v2World.introRef.active), false)
  assert.deepEqual(ierrors, [], `开场暂停用例页面报错: ${ierrors.join('; ')}`)
  await intro.close()

  // ---------- 3. 检查模式：失焦暂停 → 恢复回到检查原状态；Esc 优先退出检查 ----------
  const insp = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const xerrors = []
  insp.on('pageerror', e => xerrors.push(e.message))
  await insp.goto(url)
  await insp.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await enterAndSkip(insp)
  await insp.evaluate(() => window.__v2World.debugTeleport(1.62, -0.3, 0, -0.8))
  await insp.waitForFunction(() => document.body.innerText.includes('拿起年报'), null, { timeout: 5000 })
  await insp.keyboard.press('e')
  await insp.waitForFunction(() => window.__v2World.inspectRef.active === true, null, { timeout: 5000 })
  // 转动到一个特定角度，暂停后应保持
  await insp.evaluate(() => {
    const canvas = document.querySelector('.v2-canvas')
    canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: 640, clientY: 360, bubbles: true }))
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 700, clientY: 380, bubbles: true }))
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  })
  const rotBefore = await insp.evaluate(() => window.__v2World.inspectRef.object.rotation.y)
  await insp.evaluate(() => window.dispatchEvent(new Event('blur')))
  await insp.getByText('调查暂停').waitFor({ timeout: 5000 })
  assert.equal(await insp.evaluate(() => window.__v2World.inspectRef.active), true, '检查中失焦不应结束检查')
  const framesInspect = await insp.evaluate(() => window.__v2Stats.frames)
  await insp.waitForTimeout(450)
  assert.equal(await insp.evaluate(() => window.__v2Stats.frames), framesInspect, '检查失焦暂停时渲染应冻结')
  assert.ok(await outGain(insp) < 0.01, '检查失焦暂停时输出静音')
  await insp.getByRole('button', { name: '继续调查' }).click()
  await insp.waitForFunction(() => document.body.innerText.includes('拖动旋转'), null, { timeout: 5000 })
  assert.equal(await insp.evaluate(() => window.__v2World.inspectRef.active), true, '恢复后应回到检查状态')
  assert.equal(await insp.evaluate(() => window.__v2World.inspectRef.object.rotation.y), rotBefore, '恢复后物件角度应保持')
  // Esc 优先退出检查，而不是进入暂停
  await insp.keyboard.press('Escape')
  await insp.waitForFunction(() => window.__v2World.inspectRef.active === false, null, { timeout: 5000 })
  assert.equal(await insp.evaluate(() => document.body.innerText.includes('调查暂停')), false, 'Esc 应优先退出检查而非暂停')
  assert.deepEqual(xerrors, [], `检查暂停用例页面报错: ${xerrors.join('; ')}`)
  await insp.close()

  console.log('v2 暂停/声音/恢复检查通过：切画质改音量静音、字幕冻结、片头与检查原状态恢复、Esc 优先级正确')
} finally {
  await browser?.close()
  await server.close()
}
