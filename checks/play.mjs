import assert from 'node:assert/strict'
import { check, snapshot } from './visual.mjs'

const route = [
  [['北坡逐时表','测点索引卡']],
  ['18:18',['西洞相机底片','车辆派班卡'],1],
  ['18:20',[3,1,2,0],['转接台小票','里弄演习折页']],
  ['叠图','D4',['十七户退件袋','门牌变更附表']],
  [['剪接工作卡','声库借用签'],'18:08',['天台值日册','七码头连拍条'],2],
  [['移交清单','绿皮交接规程'],['第十四号存根','早班汇录单'],[2,5,4,1,0,3],1],
]

await check(async page => {
  page.setDefaultTimeout(5000)
  const button = name => page.getByRole('button', { name, exact: true })
  const click = name => button(name).click()
  const mobile = process.env.MOBILE === '1'
  const snap = name => snapshot(page, (mobile ? 'phone-' : '') + name)
  const options = page.locator('.option')
  const tab = async name => { if (mobile) await click(name) }
  if (mobile) await page.setViewportSize({ width: 375, height: 730 })
  await click('开始调查')
  for (const [index, steps] of route.entries()) {
    await click(index === 0 ? '打开档案箱' : '翻开案卷')
    if (!index) await snap('desk')
    await tab('案卷')
    const entries = await page.locator('.file-link').all()
    for (const entry of entries) {
      await tab('案卷')
      await entry.click()
      if (await button('试听播出带').isVisible()) {
        await click('试听播出带')
        await click('停止试听')
      }
      if (await button('下一张底片').isVisible()) {
        await click('下一张底片')
        await snap('film')
        await click('下一张底片')
        await click('上一张底片')
      }
      if (await button('翻看背面').isVisible()) await click('翻看背面')
    }
    for (const [n, answer] of steps.entries()) {
      await tab('校对')
      if (!index) {
        await click('批注 0/3')
        await click('移交清单')
        await click('市气象年报')
        await click('提交校对')
        assert.ok(await page.locator('.feedback').innerText())
      }
      if (answer === '叠图') {
        await click('向东')
        await click('向南')
        await snap('map')
      } else if (answer === 'D4') await click('D4')
      else if (typeof answer === 'string') await page.getByLabel('标准时').fill(answer)
      else if (typeof answer === 'number') await options.nth(answer).click()
      else for (const key of answer) {
        if (typeof key === 'number') await options.nth(key).click()
        else await click(key)
      }
      if (index === 5 && n === 2) await snap('order')
      await click('提交校对')
      await page.getByRole('heading', { name: '校对通过' }).waitFor()
      await click('继续')
    }
    await click('下一章')
    console.log(`通过第 ${index + 1} 卷`)
  }
  await page.getByRole('heading', { name: '雨停以后' }).waitFor()
  await click('起草报告')
  await click('调查笔记')
  assert.notEqual(await page.locator('.stats span').first().textContent(), '调查 00:00:00')
  await click('关闭')
  for (const [index, title] of ['晴天','雨量不明','局部降雨','明日有雨'].entries()) {
    await options.nth(index ? 1 : 0).click()
    if (index) await options.nth(index + 1).click()
    if (index === 3) await snap('report')
    await click('签发报告')
    await click('确认')
    await page.getByRole('heading', { name: title, exact: true }).waitFor()
    await snap(`end${index}`)
    if (index < 3) await click('重拟报告')
  }
  await click('回到标题')
  await page.reload()
  await click('结局回廊')
  assert.equal(await page.locator('.list-button:enabled').count(), 4)
  await click('关闭')
  await click('继续调查')
  await click('调查笔记')
  await click('章节回溯')
  await click('第一章 桥洞没有积水')
  await click('确认')
  await page.getByRole('heading', { name: '桥洞没有积水', exact: true }).waitFor()
  console.log('四个结局、收藏和回溯通过')
})
