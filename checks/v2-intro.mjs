import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { join } from 'node:path'

// 开场演出检查：黑幕渐隐、运镜连续（0.25s 采样位移与转角）、两个停留点、柜边暗场剪切、
// 运镜期间输入冻结、减弱动效模式、自然播完与跳过落位一致。
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const url = server.resolvedUrls.local[0] + 'v2.html'
let browser

async function sampleIntro(page) {
  return page.evaluate(() => {
    const intro = window.__v2World.introRef
    const out = []
    for (let t = 0; t <= 25.75; t += 0.25) {
      const p = intro.samplePose(t)
      out.push({ t, px: p.pos.x, py: p.pos.y, pz: p.pos.z, lx: p.look.x, ly: p.look.y, lz: p.look.z })
    }
    return { samples: out, cuts: intro.cuts }
  })
}

function analyze({ samples, cuts }) {
  let maxStep = 0
  let maxAngle = 0
  let cutCount = 0
  const angles = []
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]
    const b = samples[i]
    const crossesCut = cuts.some(c => a.t <= c && c < b.t)
    if (crossesCut) {
      // 剪切本身是跳变，不参与连续镜头的位移/转角统计
      cutCount++
      continue
    }
    const step = Math.hypot(b.px - a.px, b.py - a.py, b.pz - a.pz)
    maxStep = Math.max(maxStep, step)
    const da = [a.lx - a.px, a.ly - a.py, a.lz - a.pz]
    const db = [b.lx - b.px, b.ly - b.py, b.lz - b.pz]
    const la = Math.hypot(...da)
    const lb = Math.hypot(...db)
    const cos = Math.min(1, Math.max(-1, (da[0] * db[0] + da[1] * db[1] + da[2] * db[2]) / (la * lb)))
    const angle = (Math.acos(cos) * 180) / Math.PI
    angles.push({ t: b.t, angle })
    maxAngle = Math.max(maxAngle, angle)
  }
  return { maxStep, maxAngle, cutCount, angles }
}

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

  // 运镜期间输入冻结
  assert.equal(await page.evaluate(() => window.__v2World.controlsRef.paused), true, '运镜期间应关闭移动输入')
  await page.keyboard.down('w')
  await page.waitForTimeout(300)
  await page.keyboard.up('w')

  // 连续镜头采样：0.25 秒步长，位移连续、标准模式转角 ≤25°（切口另计）
  const data = await sampleIntro(page)
  const { maxStep, maxAngle, cutCount, angles } = analyze(data)
  assert.ok(maxStep < 0.45, `镜头出现瞬移: ${maxStep.toFixed(3)}m/0.25s`)
  assert.ok(maxStep > 0.05, '镜头应确实在移动')
  assert.ok(cutCount >= 1, '应有一次借暗场遮挡的剪切')
  assert.ok(maxAngle <= 25, `标准模式转角超过 25°/0.25s: 最大 ${maxAngle.toFixed(1)}° @ ${angles.find(a => a.angle === maxAngle)?.t}s`)
  // 两个停留点：柜前（11.0–11.6s）与红伞（14.6–15.2s）位移与转角都很小
  for (const [t0, t1, name] of [[11.0, 11.6, '档案柜'], [14.6, 15.2, '红伞']]) {
    const p0 = await page.evaluate(t => window.__v2World.introRef.samplePose(t), t0)
    const p1 = await page.evaluate(t => window.__v2World.introRef.samplePose(t), t1)
    const move = Math.hypot(p1.pos.x - p0.pos.x, p1.pos.y - p0.pos.y, p1.pos.z - p0.pos.z)
    assert.ok(move < 0.2, `${name}停留点应基本静止: ${move.toFixed(3)}m/0.6s`)
  }

  // 分镜关键帧截图（验收材料）
  if (process.env.SCREENSHOTS) {
    for (const t of [0.6, 6, 11.2, 13.4, 15, 19.5, 23]) {
      await page.evaluate(tt => window.__v2World.debugSeekIntro(tt), t)
      await page.waitForTimeout(120)
      await page.screenshot({ path: join(process.env.SCREENSHOTS, `开场-${String(t).replace('.', '_')}s.png`) })
    }
  }

  // 自然播完：跳过按钮消失、控制器恢复、玩家站到电话前并可交互、落位与终帧一致
  await page.evaluate(() => window.__v2World.debugSeekIntro(25.9))
  await page.waitForFunction(() => !document.body.innerText.includes('跳过开场'), null, { timeout: 5000 })
  await page.waitForFunction(() => window.__v2World.controlsRef.paused === false, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('拿起听筒'), null, { timeout: 5000 })
  const land = await page.evaluate(() => window.__v2World.getPos())
  assert.ok(Math.abs(land.x - 2.15) < 0.01 && Math.abs(land.z + 0.4) < 0.01, `自然播完落位应与终帧一致: ${JSON.stringify(land)}`)
  assert.deepEqual(errors, [], `开场页面报错: ${errors.join('; ')}`)
  await page.close()

  // ---------- 减弱动效模式：不推向暗边、不闪灯，用黑幕遮挡同一处切口；跳过落位一致 ----------
  const rpage = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const rerrors = []
  rpage.on('pageerror', e => rerrors.push(e.message))
  await rpage.goto(url)
  await rpage.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await rpage.evaluate(() => window.__v2World.setSettings({ quality: 'medium', sensitivity: 1, volume: 0.7, lightning: true, motion: 'reduced' }))
  await rpage.getByRole('button', { name: /进入旧气象站/ }).click()
  await rpage.waitForFunction(() => window.__v2World?.introRef?.active === true, null, { timeout: 15000 })
  const rdata = await sampleIntro(rpage)
  const rAnalyze = analyze(rdata)
  assert.ok(rAnalyze.maxAngle <= 25, `减弱模式转角应 ≤25°: ${rAnalyze.maxAngle.toFixed(1)}°`)
  // 减弱模式在 12.2–13.5 停在柜前（不向暗边推近），且用黑幕盖住切口
  await rpage.evaluate(() => window.__v2World.debugSeekIntro(12.25))
  const holdA = await rpage.evaluate(() => {
    const p = window.__v2World.introRef.camera.position
    return { x: p.x, z: p.z }
  })
  await rpage.evaluate(() => window.__v2World.debugSeekIntro(13.4))
  const holdB = await rpage.evaluate(() => {
    const p = window.__v2World.introRef.camera.position
    return { x: p.x, z: p.z }
  })
  assert.ok(Math.hypot(holdB.x - holdA.x, holdB.z - holdA.z) < 0.02, '减弱模式切镜前应停在柜前')
  await rpage.evaluate(() => window.__v2World.debugSeekIntro(13.1))
  const veilCut = await rpage.evaluate(() => Number(document.querySelector('.v2-intro-veil')?.style.opacity ?? -1))
  assert.ok(veilCut > 0.85, `减弱模式应以黑幕遮挡切口: ${veilCut}`)
  await rpage.evaluate(() => window.__v2World.debugSeekIntro(14.6))
  const veilAfter = await rpage.evaluate(() => Number(document.querySelector('.v2-intro-veil')?.style.opacity ?? -1))
  assert.ok(veilAfter < 0.2, `减弱模式切口后应已渐显: ${veilAfter}`)
  // 减弱模式不做闪灯：17.1s 处台灯亮度保持正常 6
  await rpage.evaluate(() => window.__v2World.debugSeekIntro(17.1))
  await rpage.waitForTimeout(80)
  const lampLevel = await rpage.evaluate(() => window.__v2World.stationRef.lights.lampLight.intensity)
  assert.ok(Math.abs(lampLevel - 6) < 0.01, `减弱模式不应闪灯: 台灯强度 ${lampLevel}`)
  // 跳过落位与自然播完一致
  await rpage.getByRole('button', { name: /跳过开场/ }).click()
  await rpage.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  const skipLand = await rpage.evaluate(() => window.__v2World.getPos())
  assert.ok(Math.abs(skipLand.x - 2.15) < 0.01 && Math.abs(skipLand.z + 0.4) < 0.01, `跳过落位应与自然播完一致: ${JSON.stringify(skipLand)}`)
  assert.deepEqual(rerrors, [], `减弱模式页面报错: ${rerrors.join('; ')}`)
  await rpage.close()

  console.log(`v2 开场演出检查通过：最大步长 ${maxStep.toFixed(3)}m/0.25s、最大转角 ${maxAngle.toFixed(1)}°/0.25s、剪切 ${cutCount} 次、两处停留、减弱模式与落位一致`)
} finally {
  await browser?.close()
  await server.close()
}
