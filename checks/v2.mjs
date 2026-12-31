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
  const warnings = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') warnings.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto(server.resolvedUrls.local[0] + 'v2.html')

  // 主菜单背景即动态 3D 办公室：未进入前渲染循环已在出帧
  await page.waitForFunction(() => window.__v2Stats?.frames > 20, null, { timeout: 30000 })
  await page.getByRole('button', { name: '新调查' }).waitFor({ timeout: 5000 })

  await page.getByRole('button', { name: '新调查' }).click()
  // 开场演出：黑幕与跳过按钮出现，渲染在跑；跳过应落到电话前的合法站位
  await page.waitForFunction(() => document.body.innerText.includes('跳过开场'), null, { timeout: 15000 })
  await page.waitForFunction(() => window.__v2Stats?.frames > 10, null, { timeout: 15000 })
  await page.getByRole('button', { name: /跳过开场/ }).click()
  await page.waitForFunction(() => window.__v2Stats?.frames > 30, null, { timeout: 30000 })
  const land = await page.evaluate(() => window.__v2World.getPos())
  assert.ok(land.x >= -3.12 && land.x <= 3.12 && land.z >= -1.32 && land.z <= 1.32, `跳过后站位越界: ${JSON.stringify(land)}`)
  await page.waitForFunction(() => document.body.innerText.includes('拿起听筒'), null, { timeout: 5000 })
  // 回到初始出生点朝向，继续后续漫游测试
  await page.evaluate(() => window.__v2World.debugTeleport(0.4, 1.2, 0, 0))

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

  // 出生点必须在房间内
  const spawn = await page.evaluate(() => window.__v2World.getPos())
  assert.ok(spawn.x >= -3.12 && spawn.x <= 3.12 && spawn.z >= -1.32 && spawn.z <= 1.32, `出生点越界: ${JSON.stringify(spawn)}`)

  // 任务01验收：从出生点用真实键盘向各方向连续移动 10 秒，不得穿墙、越界或卡死
  const framesBeforeWander = await page.evaluate(() => window.__v2Stats.frames)
  const route = [['w'], ['w', 'd'], ['d'], ['s', 'd'], ['s'], ['s', 'a'], ['a'], ['w', 'a']]
  let pressed = []
  for (const keys of route) {
    for (const key of pressed) if (!keys.includes(key)) await page.keyboard.up(key)
    for (const key of keys) if (!pressed.includes(key)) await page.keyboard.down(key)
    pressed = keys
    await page.waitForTimeout(1250)
  }
  for (const key of pressed) await page.keyboard.up(key)
  const wander = await page.evaluate(() => ({
    pos: window.__v2World.getPos(),
    frames: window.__v2Stats.frames,
  }))
  assert.ok(Number.isFinite(wander.pos.x) && Number.isFinite(wander.pos.z), '位置出现 NaN')
  assert.ok(wander.pos.x >= -3.12 && wander.pos.x <= 3.12 && wander.pos.z >= -1.32 && wander.pos.z <= 1.32, `移动后越界: ${JSON.stringify(wander.pos)}`)
  assert.ok(wander.frames > framesBeforeWander + 100, '移动期间渲染卡死')

  // 走近台灯应出现提示，按 E 可关灯
  await page.evaluate(() => window.__v2World.debugTeleport(1.06, -0.55, 0, -0.57))
  await page.waitForFunction(() => document.body.innerText.includes('台灯'), null, { timeout: 5000 })
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, 'v2-interact.png') })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.state.lampOn === false, null, { timeout: 5000 })

  // 长按 E（repeat 事件）不允许连续触发开关
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', repeat: true })))
  await page.waitForTimeout(200)
  assert.equal(await page.evaluate(() => window.__v2World.state.lampOn), false, 'repeat 按键不应触发交互')
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', repeat: false })))
  await page.waitForFunction(() => window.__v2World.state.lampOn === true, null, { timeout: 5000 })

  // 档案柜抽屉可拉开
  await page.evaluate(() => window.__v2World.debugTeleport(-2.7, -0.35, 0, -0.68))
  await page.waitForFunction(() => document.body.innerText.includes('拉开抽屉'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.state.drawerOpen === true, null, { timeout: 5000 })

  // ---------- A1：抽屉关闭 / 拉动中 / 状态变化后均不可拿取便签，完全打开才可拿 ----------
  await page.waitForTimeout(650)
  // 先关回抽屉（抽屉已拉出 0.4m，前板更近更低，需更大俯角），按项目经理报告的精确机位复现「关闭仍可拿」负向用例
  await page.evaluate(() => window.__v2World.debugTeleport(-2.7, -0.35, 0, -1.14))
  await page.waitForFunction(() => document.body.innerText.includes('关上抽屉'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.state.drawerOpen === false, null, { timeout: 5000 })
  await page.waitForTimeout(650)
  await page.evaluate(() => window.__v2World.debugTeleport(-2.678, -0.69, -0.029, -0.825))
  await page.waitForTimeout(500)
  assert.equal(await page.evaluate(() => document.body.innerText.includes('拿起便签')), false, '抽屉关闭时不应提示拿起便签')
  await page.keyboard.press('e')
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(() => window.__v2World.inspectRef.active), false, '抽屉关闭时不应能拿取便签')

  // 拉动过程中（未停稳）也不可拿取
  await page.evaluate(() => window.__v2World.debugTeleport(-2.7, -0.35, 0, -0.68))
  await page.waitForFunction(() => document.body.innerText.includes('拉开抽屉'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.state.drawerOpen === true, null, { timeout: 5000 })
  await page.evaluate(() => window.__v2World.debugTeleport(-2.7, -0.35, 0, -0.88))
  await page.waitForTimeout(80)
  assert.equal(await page.evaluate(() => document.body.innerText.includes('拿起便签')), false, '抽屉拉动中不应提示拿起便签')
  await page.keyboard.press('e')
  await page.waitForTimeout(120)
  assert.equal(await page.evaluate(() => window.__v2World.inspectRef.active), false, '抽屉拉动中不应能拿取便签')

  // 停稳后可以拿取（正向），且检查物件位于独立叠加场景（与主场景深度隔离）
  await page.waitForFunction(() => window.__v2World.stationRef.isNoteAvailable() === true, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('拿起便签'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === true, null, { timeout: 5000 })
  const isolated = await page.evaluate(() => {
    const i = window.__v2World.inspectRef
    return i.object?.parent === i.overlayCamera && i.overlayCamera !== window.__v2World.inspectRef.camera
  })
  assert.ok(isolated, '检查物件应在独立叠加场景渲染（深度隔离）')
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, '003A-便签检查-深度隔离.png') })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === false, null, { timeout: 5000 })

  // 执行时二次校验：提示出现后抽屉被关回，按 E 必须拒绝
  await page.waitForFunction(() => document.body.innerText.includes('拿起便签'), null, { timeout: 5000 })
  await page.evaluate(() => window.__v2World.stationRef.setDrawer(false))
  await page.keyboard.press('e')
  await page.waitForTimeout(250)
  assert.equal(await page.evaluate(() => window.__v2World.inspectRef.active), false, '状态变化后执行时应二次校验拒绝')
  // 重新拉开并停稳，留给后续便签检查用例
  await page.evaluate(() => window.__v2World.stationRef.setDrawer(true))
  await page.waitForFunction(() => window.__v2World.stationRef.isNoteAvailable() === true, null, { timeout: 5000 })

  // 拿起年报进入检查模式：拖拽旋转、Esc 放回后恢复原位
  await page.evaluate(() => window.__v2World.debugTeleport(1.62, -0.3, 0, -0.8))
  await page.waitForFunction(() => document.body.innerText.includes('拿起年报'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === true, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('拖动旋转'), null, { timeout: 5000 })
  await page.evaluate(() => {
    const canvas = document.querySelector('.v2-canvas')
    canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: 640, clientY: 360, bubbles: true }))
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 760, clientY: 380, bubbles: true }))
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  })
  await page.waitForTimeout(150)
  const rotated = await page.evaluate(() => Math.abs(window.__v2World.stationRef.objects.report.rotation.y) > 0.3)
  assert.ok(rotated, '检查模式拖拽应旋转物件')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === false, null, { timeout: 5000 })
  const restored = await page.evaluate(() => {
    const report = window.__v2World.stationRef.objects.report
    return Math.abs(report.position.z + 1.02) < 0.05 && Math.abs(report.rotation.y - 0.16) < 0.05
  })
  assert.ok(restored, '放回后年报应恢复原位与朝向')

  // 拉开抽屉后可拿起便签进入检查模式
  await page.evaluate(() => window.__v2World.debugTeleport(-2.7, -0.35, 0, -0.88))
  await page.waitForFunction(() => document.body.innerText.includes('拿起便签'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === true, null, { timeout: 5000 })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__v2World.inspectRef.active === false, null, { timeout: 5000 })

  // 拿起听筒：三声轻响字幕出现；接听近景下可小幅转头、不能走动、线端始终连着；放回后恢复移动
  await page.evaluate(() => window.__v2World.debugTeleport(1.9, -0.35, -0.28, -0.6))
  await page.waitForFunction(() => document.body.innerText.includes('拿起听筒'), null, { timeout: 5000 })
  // 跳过开场的手势通常已锁定指针；仅在未锁定时点击画面锁定（锁定态点击会产生真实位移转走视角）
  if (!(await page.evaluate(() => !!document.pointerLockElement))) {
    await page.mouse.click(640, 360)
    await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 5000 })
  }
  await page.waitForFunction(() => document.body.innerText.includes('拿起听筒'), null, { timeout: 5000 })
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.state.phoneHeld === true, null, { timeout: 5000 })
  await page.waitForFunction(() => document.body.innerText.includes('十九年前的气象记录'), null, { timeout: 6000 })
  await page.waitForFunction(() => document.body.innerText.includes('放回听筒'), null, { timeout: 5000 })
  const yaw0 = (await page.evaluate(() => window.__v2World.getRot())).yaw
  await page.evaluate(() => document.querySelector('.v2-canvas').dispatchEvent(new MouseEvent('mousemove', { movementX: 1500, movementY: 0, bubbles: true })))
  await page.waitForTimeout(100)
  const yaw1 = (await page.evaluate(() => window.__v2World.getRot())).yaw
  assert.ok(Math.abs(yaw1 - yaw0) > 0.3, '接听时仍应可小幅转头')
  assert.ok(Math.abs(yaw1 - yaw0) <= 0.61, `接听近景视角应受限: ${(yaw1 - yaw0).toFixed(2)}`)
  const phonePos = await page.evaluate(() => window.__v2World.getPos())
  await page.keyboard.down('s')
  await page.waitForTimeout(450)
  await page.keyboard.up('s')
  const phonePosAfter = await page.evaluate(() => window.__v2World.getPos())
  assert.equal(phonePosAfter.x, phonePos.x, '接听近景不应能走动')
  assert.equal(phonePosAfter.z, phonePos.z, '接听近景不应能走动')
  const cordGap = await page.evaluate(() => {
    const s = window.__v2World.stationRef.getPhoneCordEnd()
    return s.cord.distanceTo(s.handset)
  })
  assert.ok(cordGap < 0.02, `电话线末端应始终连着听筒: 间隙 ${cordGap}`)
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__v2World.state.phoneHeld === false, null, { timeout: 5000 })
  await page.keyboard.down('s')
  await page.waitForTimeout(350)
  await page.keyboard.up('s')
  const phonePosBack = await page.evaluate(() => window.__v2World.getPos())
  assert.ok(Math.hypot(phonePosBack.x - phonePosAfter.x, phonePosBack.z - phonePosAfter.z) > 0.1, '放回听筒后应恢复移动')

  // Esc 暂停应冻结渲染，继续后恢复出帧
  await page.keyboard.press('Escape')
  await page.getByText('调查暂停').waitFor({ timeout: 5000 })
  const frozen = await page.evaluate(() => window.__v2Stats.frames)
  await page.waitForTimeout(450)
  assert.equal(await page.evaluate(() => window.__v2Stats.frames), frozen, '暂停时渲染应冻结')
  await page.getByRole('button', { name: '继续调查' }).click()
  await page.waitForFunction(f => window.__v2Stats.frames > f + 10, frozen, { timeout: 5000 })

  // 浏览器失焦应自动暂停，且暂停时指针锁必须释放
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.getByText('调查暂停').waitFor({ timeout: 5000 })
  assert.equal(await page.evaluate(() => document.pointerLockElement), null, '暂停时应释放指针锁定')
  await page.getByRole('button', { name: '继续调查' }).click()

  assert.deepEqual(errors, [], `页面报错: ${errors.join('; ')}`)
  assert.equal(warnings.filter(w => /deprecated|has been removed/i.test(w)).length, 0, `不应出现弃用/回退警告: ${warnings.join(' | ')}`)
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, 'v2-station.png') })
  console.log('v2 冒烟检查通过：渲染循环正常，无页面报错')
} finally {
  await browser?.close()
  await server.close()
}
