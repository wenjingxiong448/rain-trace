import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

// 真实玩家操作测试：所有状态变化只通过键鼠/触控事件产生，禁止 debugTeleport。
// getPos/getRot 仅作为"看画面"的观察反馈来引导真实输入（转向、走位），不直接改写任何状态。
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const url = server.resolvedUrls.local[0] + 'v2.html'

const SENS = 0.0022
const CX = 640
const CY = 360

async function pose(page) {
  return page.evaluate(() => ({ ...window.__v2World.getPos(), ...window.__v2World.getRot() }))
}

// 真实鼠标事件转动视角：指针锁定下 movementX/movementY 是唯一可靠的增量注入方式。
// （page.mouse.move 的绝对坐标在锁定状态下会被画布捕获路由，增量不可控。）
async function look(page, dx, dy) {
  await page.evaluate(({ dx, dy }) => {
    document.querySelector('.v2-canvas').dispatchEvent(
      new MouseEvent('mousemove', { movementX: dx, movementY: dy, bubbles: true }),
    )
  }, { dx, dy })
}

// 真实键鼠走向目标点并校准俯仰
async function walkTo(page, tx, tz, stopDist, maxSteps = 70) {
  for (let i = 0; i < maxSteps; i++) {
    if (await page.evaluate(() => document.body.innerText.includes('拿起年报'))) return
    const { x, z, yaw, pitch } = await pose(page)
    const dx = tx - x
    const dz = tz - z
    const dist = Math.hypot(dx, dz)
    if (dist <= stopDist) {
      const wantPitch = -Math.atan2(1.62 - 0.85, Math.max(dist, 0.25))
      const perr = wantPitch - pitch
      if (Math.abs(perr) > 0.02) await look(page, 0, -perr / SENS)
      await page.waitForTimeout(150)
      return
    }
    const want = Math.atan2(-dx, -dz)
    let err = want - yaw
    err = Math.atan2(Math.sin(err), Math.cos(err))
    if (Math.abs(err) > 0.04) await look(page, -err / SENS, 0)
    const wantPitch = -Math.atan2(1.62 - 0.9, Math.max(dist, 0.4))
    await look(page, 0, -(wantPitch - pitch) / SENS)
    await page.keyboard.down('w')
    await page.waitForTimeout(200)
    await page.keyboard.up('w')
  }
  assert.fail(`未能走到目标 (${tx}, ${tz})`)
}

// 朝一个墙外目标持续走 seconds 秒，用于穿墙回归
async function walkIntoWall(page, tx, tz, seconds) {
  const start = Date.now()
  while (Date.now() - start < seconds * 1000) {
    const { x, z, yaw } = await pose(page)
    const dx = tx - x
    const dz = tz - z
    const want = Math.atan2(-dx, -dz)
    let err = want - yaw
    err = Math.atan2(Math.sin(err), Math.cos(err))
    if (Math.abs(err) > 0.04) await look(page, -err / SENS, 0)
    await page.keyboard.down('w')
    await page.waitForTimeout(150)
    await page.keyboard.up('w')
  }
  const { x, z } = await pose(page)
  assert.ok(x >= -3.12 && x <= 3.12 && z >= -1.32 && z <= 1.32, `穿墙: (${x.toFixed(2)}, ${z.toFixed(2)})`)
}

let browser
try {
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true })

  // ---------- 真实玩家全流程 ----------
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto(url)
  await page.getByRole('button', { name: '新调查' }).click()
  await page.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
  await page.getByRole('button', { name: /跳过开场/ }).click()
  await page.waitForFunction(() => window.__v2Stats?.frames > 30, null, { timeout: 30000 })

  // 跳过开场后站在电话前：若尚未锁定则点击画面锁定（跳过按钮本身就是一次手势，通常会直接锁定）
  if (!(await page.evaluate(() => !!document.pointerLockElement))) {
    await page.mouse.click(CX, CY)
    await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 5000 })
  }
  // 转身 180° 面向房间
  await look(page, Math.PI / SENS, 0)
  await page.waitForTimeout(150)

  // 前进与转向
  const rot0 = await pose(page)
  await page.keyboard.down('w')
  await page.waitForTimeout(700)
  await page.keyboard.up('w')
  await look(page, 240, 120)
  const rot1 = await pose(page)
  assert.ok(Math.hypot(rot1.x - rot0.x, rot1.z - rot0.z) > 0.2, 'W 键应产生位移')
  assert.ok(Math.abs(rot1.yaw - rot0.yaw) > 0.1 && Math.abs(rot1.pitch - rot0.pitch) > 0.1, '鼠标应转动视角')

  // 走到办公桌前拿起年报（全程真实输入），检查模式拖拽旋转、滚轮缩放、Esc 放回
  await walkTo(page, 1.62, -1.02, 0.75)
  await page.waitForFunction(() => document.body.innerText.includes('拿起年报'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === true, null, { timeout: 5000 })
  await page.mouse.move(640, 360)
  await page.mouse.down()
  await page.mouse.move(770, 390, { steps: 8 })
  await page.mouse.up()
  await page.mouse.wheel(0, -260)
  await page.waitForTimeout(200)
  const inspected = await page.evaluate(() => {
    const report = window.__v2World.stationRef.objects.report
    return Math.abs(report.rotation.y) > 0.3 && report.position.z < -0.28 && report.position.z > -0.82
  })
  assert.ok(inspected, '检查模式应可拖拽旋转与滚轮缩放')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === false, null, { timeout: 5000 })

  // 放回后按真实玩家习惯点击画面重新锁定视角，再转身离开桌子
  await page.mouse.click(CX, CY)
  await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 5000 })
  await look(page, Math.PI / SENS, 0)
  await page.waitForTimeout(150)
  const posAfterNote = await pose(page)
  for (let i = 0; i < 2; i++) {
    await page.keyboard.down('w')
    await page.waitForTimeout(280)
    await page.keyboard.up('w')
    await page.waitForTimeout(80)
  }
  const posAfterMove = await pose(page)
  assert.ok(Math.hypot(posAfterMove.x - posAfterNote.x, posAfterMove.z - posAfterNote.z) > 0.1, '关闭年报后应恢复移动')

  // 穿墙回归：向四面墙持续走，均应被挡在房间内
  await walkIntoWall(page, -6, 0.3, 2.2)
  await walkIntoWall(page, 0.4, 4, 2.2)
  await walkIntoWall(page, 0.4, -4, 2.2)
  await walkIntoWall(page, 6, 0.9, 2.2)

  // 反复进入退出不应泄漏或报错（返回主菜单会销毁并重建世界）
  for (let cycle = 0; cycle < 3; cycle++) {
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '返回主菜单' }).click()
    await page.getByRole('button', { name: '新调查' }).waitFor({ timeout: 5000 })
    await page.waitForFunction(() => !!window.__v2World && window.__v2Stats?.frames > 5, null, { timeout: 15000 })
    await page.getByRole('button', { name: '新调查' }).click()
    await page.waitForTimeout(200)
    if (await page.getByRole('button', { name: '确认覆盖并开始' }).isVisible().catch(() => false)) {
      await page.getByRole('button', { name: '确认覆盖并开始' }).click()
    }
    await page.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
    await page.getByRole('button', { name: /跳过开场/ }).click()
    await page.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  }
  assert.deepEqual(errors, [], `真实流程页面报错: ${errors.join('; ')}`)
  await page.close()

  // ---------- 画质切换实际生效 ----------
  const qpage = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const qerrors = []
  qpage.on('pageerror', e => qerrors.push(e.message))
  await qpage.goto(url)
  await qpage.getByRole('button', { name: '新调查' }).click()
  await qpage.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
  await qpage.getByRole('button', { name: /跳过开场/ }).click()
  await qpage.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await qpage.keyboard.press('Escape')
  await qpage.getByText('调查暂停').waitFor({ timeout: 5000 })
  const expect = [['高', 2000, true], ['低', 600, false], ['中', 1200, true]]
  for (const [label, rainCount, shadows] of expect) {
    await qpage.getByRole('button', { name: /^[低中高]$/ }).click()
    // 档位文本在暂停面板读取；统计在恢复渲染后才会刷新。
    assert.equal(
      await qpage.evaluate(() => document.querySelector('.v2-setting button').textContent),
      label,
      '画质按钮应显示当前档位',
    )
    await qpage.getByRole('button', { name: '继续调查' }).click()
    await qpage.waitForFunction(
      ([n, sh]) => window.__v2World.rainRef.drops.length === n && window.__v2Stats.shadowMapEnabled === sh,
      [rainCount, shadows],
      { timeout: 8000 },
    )
    const actual = await qpage.evaluate(() => ({
      shadows: window.__v2Stats.shadowMapEnabled,
      ratio: window.__v2Stats.pixelRatio,
    }))
    assert.equal(actual.shadows, shadows, `画质 ${label} 阴影应实际生效`)
    assert.ok(actual.ratio > 0, '渲染分辨率应有效')
    await qpage.keyboard.press('Escape')
    await qpage.getByText('调查暂停').waitFor({ timeout: 5000 })
  }
  assert.deepEqual(qerrors, [], '画质切换不应报错')

  // 闪电与动效开关实际生效
  await qpage.locator('.v2-setting', { hasText: '闪电' }).getByRole('button').click()
  await qpage.getByRole('button', { name: '继续调查' }).click()
  await qpage.waitForFunction(() => window.__v2World.rainRef.lightningEnabled === false, null, { timeout: 5000 })
  await qpage.waitForTimeout(1300)
  const noFlash = await qpage.evaluate(() => window.__v2World.rainRef.flashLevel === 0 && window.__v2World.rainRef.lightning.intensity === 0)
  assert.ok(noFlash, '关闭闪电后不应再出现闪光与雷声调度')
  await qpage.keyboard.press('Escape')
  await qpage.getByText('调查暂停').waitFor({ timeout: 5000 })
  await qpage.locator('.v2-setting', { hasText: '动态效果' }).getByRole('button').click()
  await qpage.getByRole('button', { name: '继续调查' }).click()
  await qpage.waitForFunction(() => window.__v2World.stationRef.motion === 'reduced', null, { timeout: 5000 })
  const curtainA = await qpage.evaluate(() => window.__v2World.stationRef.group.children.find(c => c.geometry?.parameters?.heightSegments === 12)?.rotation.x)
  await qpage.waitForTimeout(500)
  const curtainB = await qpage.evaluate(() => window.__v2World.stationRef.group.children.find(c => c.geometry?.parameters?.heightSegments === 12)?.rotation.x)
  assert.equal(curtainA, curtainB, '动效减弱时窗帘应静止')
  await qpage.close()

  // ---------- 移动端触控 ----------
  const touchPage = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const terrors = []
  touchPage.on('pageerror', e => terrors.push(e.message))
  await touchPage.goto(url)
  await touchPage.getByRole('button', { name: '新调查' }).click()
  await touchPage.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
  await touchPage.getByRole('button', { name: /跳过开场/ }).click()
  await touchPage.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  assert.ok(await touchPage.evaluate(() => !!document.querySelector('.v2-crosshair-touch')), '移动端应有可见准星')

  // 左半屏摇杆后退（跳过开场后站在电话前，背后是开阔地）
  const t0 = await pose(touchPage)
  await touchPage.evaluate(() => {
    const canvas = document.querySelector('.v2-canvas')
    const touch = (x, y) => new Touch({ identifier: 1, target: canvas, clientX: x, clientY: y })
    canvas.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(85, 620)], changedTouches: [touch(85, 620)], bubbles: true }))
    canvas.dispatchEvent(new TouchEvent('touchmove', { touches: [touch(85, 710)], changedTouches: [touch(85, 710)], bubbles: true }))
  })
  await touchPage.waitForTimeout(500)
  await touchPage.evaluate(() => {
    const canvas = document.querySelector('.v2-canvas')
    const touch = (x, y) => new Touch({ identifier: 1, target: canvas, clientX: x, clientY: y })
    canvas.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(85, 710)], bubbles: true }))
  })
  const t1 = await pose(touchPage)
  assert.ok(t1.z > t0.z + 0.15, `触屏摇杆应移动: ${t0.z} -> ${t1.z}`)

  // 右半屏滑动观察
  const r0 = await pose(touchPage)
  await touchPage.evaluate(() => {
    const canvas = document.querySelector('.v2-canvas')
    const touch = (x, y) => new Touch({ identifier: 2, target: canvas, clientX: x, clientY: y })
    canvas.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(300, 400)], changedTouches: [touch(300, 400)], bubbles: true }))
    canvas.dispatchEvent(new TouchEvent('touchmove', { touches: [touch(210, 400)], changedTouches: [touch(210, 400)], bubbles: true }))
    canvas.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(210, 400)], bubbles: true }))
  })
  await touchPage.waitForTimeout(200)
  const r1 = await pose(touchPage)
  assert.ok(Math.abs(r1.yaw - r0.yaw) > 0.15, `触屏滑动应转动视角: ${r0.yaw} -> ${r1.yaw}`)
  assert.deepEqual(terrors, [], '触控不应报错')
  await touchPage.close()

  // ---------- WebGL 上下文丢失（需要正常 WebGL 环境）----------
  const lpage = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await lpage.goto(url)
  await lpage.getByRole('button', { name: '新调查' }).click()
  await lpage.waitForFunction(() => window.__v2Stats?.frames > 10, null, { timeout: 30000 })
  await lpage.evaluate(() => document.querySelector('.v2-canvas').dispatchEvent(new Event('webglcontextlost')))
  await lpage.getByText('画面暂时无法启动').waitFor({ timeout: 5000 })
  await lpage.close()
  await browser.close()
  browser = null

  // ---------- WebGL 不可用降级 ----------
  browser = await chromium.launch({
    channel: process.env.TEST_BROWSER || 'msedge',
    headless: true,
    args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'],
  })
  const gpage = await browser.newPage()
  await gpage.goto(url)
  // 主菜单背景即 3D：WebGL 不可用时一进页面就应出现友好提示而不是黑屏
  await gpage.getByText('画面暂时无法启动').waitFor({ timeout: 10000 })
  assert.ok(await gpage.getByRole('button', { name: '重试' }).isVisible(), '应有重试按钮')
  assert.ok(await gpage.getByRole('link', { name: /返回 1.0 档案版/ }).isVisible(), '应有返回 1.0 入口')
  await gpage.close()
  await browser.close()
  browser = null

  console.log('v2 真实玩家流程、画质生效、触控与降级检查全部通过')
} finally {
  await browser?.close()
  await server.close()
}
