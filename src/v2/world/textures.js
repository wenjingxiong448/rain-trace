import * as THREE from 'three'

// 程序化贴图工厂：全部由 Canvas 现场绘制，原创生成，无第三方资源。
// 用于墙面磨损、木纹、铁皮锈迹、带排版的纸面等，替代纯色方块的塑料感。

function canvasTexture(w, h, draw, repeat = null) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  draw(ctx, w, h)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(repeat[0], repeat[1])
  }
  return tex
}

function noise(ctx, w, h, count, alpha) {
  for (let i = 0; i < count; i++) {
    const dark = Math.random() > 0.5
    ctx.fillStyle = dark ? `rgba(30,24,16,${alpha})` : `rgba(255,250,235,${alpha})`
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5)
  }
}

// 泛黄上墙：颗粒、水渍与细裂纹
export function wallTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b0a486'
    ctx.fillRect(0, 0, w, h)
    const shade = ctx.createLinearGradient(0, 0, 0, h)
    shade.addColorStop(0, 'rgba(40,34,22,0.22)')
    shade.addColorStop(0.35, 'rgba(40,34,22,0.05)')
    shade.addColorStop(1, 'rgba(255,246,220,0.10)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, w, h)
    noise(ctx, w, h, 3600, 0.05)
    // 水渍
    for (let i = 0; i < 7; i++) {
      const x = Math.random() * w
      const y = Math.random() * h * 0.6
      const r = 40 + Math.random() * 90
      const stain = ctx.createRadialGradient(x, y, 4, x, y, r)
      stain.addColorStop(0, 'rgba(84,70,44,0.16)')
      stain.addColorStop(1, 'rgba(84,70,44,0)')
      ctx.fillStyle = stain
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    // 细裂纹
    ctx.strokeStyle = 'rgba(58,48,32,0.28)'
    ctx.lineWidth = 1
    for (let i = 0; i < 4; i++) {
      let x = Math.random() * w
      let y = Math.random() * h * 0.5
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let s = 0; s < 6; s++) {
        x += (Math.random() - 0.5) * 60
        y += 30 + Math.random() * 50
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }, [3, 1.6])
}

// 绿色墙裙：磨白划痕与上下缘光影
export function skirtTexture() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2e4a41'
    ctx.fillRect(0, 0, w, h)
    noise(ctx, w, h, 1800, 0.05)
    // 竖向磨白
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * w
      ctx.fillStyle = 'rgba(210,220,205,0.07)'
      ctx.fillRect(x, 0, 2 + Math.random() * 8, h)
    }
    ctx.fillStyle = 'rgba(255,255,240,0.16)'
    ctx.fillRect(0, 6, w, 3)
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(0, h - 10, w, 8)
    // 掉漆斑点
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = `rgba(140,132,108,${0.12 + Math.random() * 0.15})`
      ctx.beginPath()
      ctx.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1 + Math.random() * 3, Math.random() * 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }, [3.5, 1])
}

// 木纹（桌面）：木纹条、结疤与划痕
export function woodTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6a5233'
    ctx.fillRect(0, 0, w, h)
    // 木纹条
    for (let y = 0; y < h; y += 3) {
      const wave = Math.sin(y * 0.08) * 6 + Math.sin(y * 0.023) * 14
      ctx.strokeStyle = `rgba(58,42,22,${0.12 + Math.random() * 0.14})`
      ctx.lineWidth = 1 + Math.random()
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(w * 0.3, y + wave, w * 0.7, y - wave, w, y)
      ctx.stroke()
    }
    // 结疤
    for (let i = 0; i < 3; i++) {
      const x = Math.random() * w
      const y = Math.random() * h
      ctx.fillStyle = 'rgba(52,38,20,0.5)'
      ctx.beginPath()
      ctx.ellipse(x, y, 6 + Math.random() * 6, 3 + Math.random() * 4, Math.random(), 0, Math.PI * 2)
      ctx.fill()
    }
    // 使用划痕
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = `rgba(230,215,180,${0.06 + Math.random() * 0.1})`
      ctx.lineWidth = 1
      const x1 = Math.random() * w
      const y1 = Math.random() * h
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x1 + (Math.random() - 0.5) * 90, y1 + (Math.random() - 0.5) * 24)
      ctx.stroke()
    }
    noise(ctx, w, h, 900, 0.04)
  })
}

// 地板拼条
export function floorTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5c4630'
    ctx.fillRect(0, 0, w, h)
    const plank = 64
    for (let row = 0; row < h / plank; row++) {
      const offset = (row % 2) * 160
      for (let x = -160; x < w; x += 320) {
        const light = 0.9 + Math.random() * 0.2
        ctx.fillStyle = `rgba(${92 * light},${70 * light},${46 * light},1)`
        ctx.fillRect(x + offset, row * plank, 316, plank - 2)
        ctx.fillStyle = 'rgba(30,22,12,0.55)'
        ctx.fillRect(x + offset, row * plank + plank - 3, 316, 2)
        ctx.fillRect(x + offset + 314, row * plank, 2, plank)
      }
    }
    // 木纹
    for (let i = 0; i < 120; i++) {
      const y = Math.random() * h
      ctx.strokeStyle = `rgba(40,30,16,${0.08 + Math.random() * 0.1})`
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y + (Math.random() - 0.5) * 10)
      ctx.stroke()
    }
    noise(ctx, w, h, 2200, 0.06)
    // 磨损路径
    const wear = ctx.createLinearGradient(0, 0, w, 0)
    wear.addColorStop(0, 'rgba(200,185,150,0.05)')
    wear.addColorStop(0.5, 'rgba(200,185,150,0.14)')
    wear.addColorStop(1, 'rgba(200,185,150,0.05)')
    ctx.fillStyle = wear
    ctx.fillRect(0, 0, w, h)
  }, [2.6, 1.3])
}

// 铁皮柜：拉丝、锈斑与边角磨损
export function metalTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3c4a44'
    ctx.fillRect(0, 0, w, h)
    // 横向拉丝
    for (let y = 0; y < h; y += 2) {
      ctx.strokeStyle = `rgba(255,255,240,${Math.random() * 0.05})`
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    noise(ctx, w, h, 1400, 0.05)
    // 锈斑簇
    for (let i = 0; i < 9; i++) {
      const cx = Math.random() * w
      const cy = Math.random() * h
      for (let j = 0; j < 14; j++) {
        const r = 2 + Math.random() * 10
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(128,72,34,0.4)' : 'rgba(96,54,26,0.35)'
        ctx.beginPath()
        ctx.ellipse(cx + (Math.random() - 0.5) * 34, cy + (Math.random() - 0.5) * 30, r * 0.6, r * 0.4, Math.random() * 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // 边缘磨损
    ctx.fillStyle = 'rgba(200,205,195,0.14)'
    ctx.fillRect(0, 0, w, 6)
    ctx.fillRect(0, 0, 6, h)
  })
}

// 排版纸面（年报 / 便签 / 文件）
export function documentTexture({ title, lines, width = 256, height = 340, redHeader = false, stamp = null }) {
  return canvasTexture(width, height, (ctx, w, h) => {
    ctx.fillStyle = '#e6dcc0'
    ctx.fillRect(0, 0, w, h)
    noise(ctx, w, h, 500, 0.035)
    ctx.strokeStyle = 'rgba(80,64,40,0.6)'
    ctx.strokeRect(6, 6, w - 12, h - 12)
    let y = 30
    ctx.fillStyle = '#3a2f1e'
    ctx.textAlign = 'center'
    ctx.font = `${redHeader ? 'bold ' : ''}15px "SimSun", serif`
    if (redHeader) {
      ctx.fillStyle = '#8e2f2a'
      ctx.fillText(title, w / 2, y)
      ctx.fillStyle = '#3a2f1e'
    } else {
      ctx.fillText(title, w / 2, y)
    }
    y += 12
    ctx.strokeStyle = 'rgba(142,47,42,0.7)'
    ctx.beginPath()
    ctx.moveTo(w * 0.18, y)
    ctx.lineTo(w * 0.82, y)
    ctx.stroke()
    y += 26
    ctx.textAlign = 'left'
    ctx.font = '13px "SimSun", serif'
    for (const line of lines) {
      ctx.fillText(line, 22, y)
      y += 26
      ctx.strokeStyle = 'rgba(90,74,48,0.35)'
      ctx.beginPath()
      ctx.moveTo(20, y - 8)
      ctx.lineTo(w - 20, y - 8)
      ctx.stroke()
    }
    if (stamp) {
      ctx.strokeStyle = 'rgba(178,44,36,0.75)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(stamp.x, stamp.y, 26, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = 'rgba(178,44,36,0.75)'
      ctx.font = '11px serif'
      ctx.textAlign = 'center'
      ctx.fillText('北坡气象站', stamp.x, stamp.y - 2)
      ctx.fillText('档案专用', stamp.x, stamp.y + 12)
    }
  })
}

// 挂历（1998 年 8 月）
export function calendarTexture() {
  return canvasTexture(256, 380, (ctx, w, h) => {
    ctx.fillStyle = '#f0e8d2'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#8e2f2a'
    ctx.fillRect(0, 0, w, 92)
    ctx.fillStyle = '#f5e9c8'
    ctx.textAlign = 'center'
    ctx.font = 'bold 34px "Ma Shan Zheng", serif'
    ctx.fillText('八月', w / 2, 56)
    ctx.font = '14px "SimSun", serif'
    ctx.fillText('一九九八年 · 节气', w / 2, 80)
    ctx.fillStyle = '#3a3222'
    ctx.font = '16px "SimSun", serif'
    const days = ['日', '一', '二', '三', '四', '五', '六']
    days.forEach((d, i) => ctx.fillText(d, 30 + i * 33, 128))
    let day = 1
    for (let row = 0; row < 5 && day <= 31; row++) {
      for (let col = 0; col < 7 && day <= 31; col++) {
        const x = 30 + col * 33
        const y = 160 + row * 44
        ctx.fillStyle = col === 0 ? '#8e2f2a' : '#3a3222'
        ctx.fillText(String(day), x, y)
        day++
      }
    }
    ctx.fillStyle = 'rgba(90,70,40,0.5)'
    ctx.font = '12px "SimSun", serif'
    ctx.fillText('北坡气象站 赠', w / 2, h - 20)
    noise(ctx, w, h, 400, 0.04)
  })
}

// 时钟表盘
export function clockTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const c = w / 2
    ctx.fillStyle = '#e8e2cc'
    ctx.beginPath()
    ctx.arc(c, c, c - 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#2a2620'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(c, c, c - 6, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#3a352c'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 26px serif'
    ctx.fillText('12', c, 40)
    ctx.fillText('6', c, w - 40)
    ctx.fillText('3', w - 40, c)
    ctx.fillText('9', 40, c)
    ctx.strokeStyle = '#3a352c'
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2
      const long = i % 5 === 0
      ctx.lineWidth = long ? 3 : 1
      const r1 = long ? c - 30 : c - 22
      const r2 = c - 14
      ctx.beginPath()
      ctx.moveTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1)
      ctx.lineTo(c + Math.sin(a) * r2, c - Math.cos(a) * r2)
      ctx.stroke()
    }
    ctx.font = '11px serif'
    ctx.fillStyle = 'rgba(58,53,44,0.7)'
    ctx.fillText('临川钟表厂', c, c + 44)
  })
}

// 气象观测图（折线图）
export function chartTexture() {
  return canvasTexture(400, 300, (ctx, w, h) => {
    ctx.fillStyle = '#eee6cc'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(70,60,40,0.4)'
    for (let x = 30; x < w; x += 42) {
      ctx.beginPath()
      ctx.moveTo(x, 30)
      ctx.lineTo(x, h - 30)
      ctx.stroke()
    }
    for (let y = 30; y < h - 20; y += 34) {
      ctx.beginPath()
      ctx.moveTo(30, y)
      ctx.lineTo(w - 20, y)
      ctx.stroke()
    }
    ctx.fillStyle = '#3a3222'
    ctx.font = '16px "SimSun", serif'
    ctx.textAlign = 'center'
    ctx.fillText('北坡观测站 · 逐时降水观测', w / 2, 22)
    // 降水折线（8 月 17 日：全天为 0）
    ctx.strokeStyle = '#8e2f2a'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    for (let i = 0; i <= 14; i++) {
      const x = 34 + i * 26
      const y = h - 44
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.fillStyle = '#5a5040'
    ctx.font = '12px "SimSun", serif'
    ctx.fillText('降水量记录：0.0 mm（全天）', w / 2, h - 10)
    noise(ctx, w, h, 300, 0.04)
  })
}

// 搪瓷缸侧面
export function enamelTexture() {
  return canvasTexture(160, 110, (ctx, w, h) => {
    ctx.fillStyle = '#dfe3dc'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#33566b'
    ctx.fillRect(0, 0, w, 14)
    ctx.fillRect(0, h - 14, w, 14)
    ctx.fillStyle = '#8e2f2a'
    ctx.textAlign = 'center'
    ctx.font = 'bold 22px "Ma Shan Zheng", serif'
    ctx.fillText('先进生产者', w / 2, h / 2 + 8)
    noise(ctx, w, h, 260, 0.06)
    // 磕碰露铁
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = 'rgba(70,70,72,0.8)'
      ctx.beginPath()
      ctx.arc(Math.random() * w, 14 + Math.random() * (h - 28), 1.5 + Math.random() * 2, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

// 收音机刻度盘：提高亮度对比，暗处可读
export function dialTexture() {
  return canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#0e0c0a'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#e8c878'
    ctx.fillStyle = '#e8c878'
    ctx.lineWidth = 2
    ctx.font = 'bold 13px serif'
    ctx.textAlign = 'center'
    for (let i = 0; i <= 12; i++) {
      const x = 20 + i * 19.6
      const long = i % 3 === 0
      ctx.beginPath()
      ctx.moveTo(x, 56)
      ctx.lineTo(x, long ? 32 : 44)
      ctx.stroke()
      if (long) ctx.fillText(String(88 + i * 2), x, 24)
    }
    ctx.fillStyle = '#c8503e'
    ctx.font = 'bold 11px serif'
    ctx.fillText('MHz', w - 30, 82)
    ctx.fillText('中波', 26, 82)
  })
}

// 标签（打字机风）：高对比，暗处仍可辨认
export function labelTexture(text, sub = '') {
  return canvasTexture(160, 76, (ctx, w, h) => {
    ctx.fillStyle = '#e8dfc2'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(48,38,24,0.9)'
    ctx.lineWidth = 2.5
    ctx.strokeRect(4, 4, w - 8, h - 8)
    ctx.fillStyle = '#1e1810'
    ctx.textAlign = 'center'
    ctx.font = 'bold 22px "SimSun", serif'
    ctx.fillText(text, w / 2, 34)
    if (sub) {
      ctx.font = 'bold 14px "SimSun", serif'
      ctx.fillText(sub, w / 2, 58)
    }
    noise(ctx, w, h, 80, 0.04)
  })
}

// 浮尘软点：圆形径向渐变，替代方形点精灵
export function softDotTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 32
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 15)
  g.addColorStop(0, 'rgba(255,255,255,0.95)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.4)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  return new THREE.CanvasTexture(canvas)
}

// 年报背纸：压痕以明暗差记录，供 bumpMap 在斜光下显现照片轮廓
export function reportBackTexture() {
  return canvasTexture(256, 340, (ctx, w, h) => {
    ctx.fillStyle = '#c9bda0'
    ctx.fillRect(0, 0, w, h)
    noise(ctx, w, h, 700, 0.045)
    // 一张照片留下的压痕：圆角矩形轮廓略深，内部微微下陷
    const x0 = 44
    const y0 = 60
    const x1 = w - 44
    const y1 = h - 90
    ctx.fillStyle = 'rgba(92,78,52,0.10)'
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
    ctx.strokeStyle = 'rgba(70,58,38,0.55)'
    ctx.lineWidth = 3
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
    // 相片内影：站着的轮廓与水面亮斑（足够含糊，不直接给答案）
    const shade = ctx.createLinearGradient(0, y0, 0, y1)
    shade.addColorStop(0, 'rgba(120,104,72,0.16)')
    shade.addColorStop(0.55, 'rgba(140,124,92,0.10)')
    shade.addColorStop(1, 'rgba(90,76,50,0.18)')
    ctx.fillStyle = shade
    ctx.fillRect(x0 + 6, y0 + 6, x1 - x0 - 12, y1 - y0 - 12)
    ctx.fillStyle = 'rgba(150,138,106,0.2)'
    ctx.beginPath()
    ctx.ellipse(w / 2, y1 - 34, 60, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    // 四角压点
    ctx.fillStyle = 'rgba(60,50,32,0.5)'
    for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      ctx.beginPath()
      ctx.arc(px + 1, py + 1, 3, 0, Math.PI * 2)
      ctx.fill()
    }
    // 复写纸留下的字迹残影
    ctx.fillStyle = 'rgba(60,52,38,0.28)'
    ctx.font = '14px "SimSun", serif'
    ctx.textAlign = 'left'
    ctx.fillText('（背面残留复写痕迹）', 24, h - 40)
  })
}

// 手写便签：值班复听记号（手绘刻度与红缺口，对应调谐目标位置）
export function noteTexture() {
  return canvasTexture(200, 260, (ctx, w, h) => {
    ctx.fillStyle = '#e9dfc2'
    ctx.fillRect(0, 0, w, h)
    noise(ctx, w, h, 300, 0.04)
    ctx.fillStyle = '#2e3440'
    ctx.font = '20px "Ma Shan Zheng", serif'
    ctx.textAlign = 'left'
    ctx.fillText('复听记号', 22, 42)
    // 手绘刻度尺：刻度旁的缺口（红）标出应调到的位置
    ctx.strokeStyle = 'rgba(46,52,64,0.85)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(20, 96)
    ctx.lineTo(180, 96)
    ctx.stroke()
    for (let i = 0; i <= 10; i++) {
      const x = 20 + i * 16
      const long = i % 5 === 0
      ctx.beginPath()
      ctx.moveTo(x, 96)
      ctx.lineTo(x, long ? 82 : 88)
      ctx.stroke()
    }
    // 红缺口（在自左 2/3 略偏右处）
    ctx.fillStyle = '#a0352c'
    ctx.beginPath()
    ctx.moveTo(128, 96)
    ctx.lineTo(121, 78)
    ctx.lineTo(135, 78)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(160,53,44,0.9)'
    ctx.beginPath()
    ctx.moveTo(128, 78)
    ctx.lineTo(128, 112)
    ctx.stroke()
    ctx.fillStyle = '#2e3440'
    ctx.font = '16px "Ma Shan Zheng", serif'
    ctx.fillText('临川台 19:00', 22, 138)
    ctx.fillText('照红缺口对', 22, 174)
    ctx.font = '16px "Ma Shan Zheng", serif'
    ctx.textAlign = 'right'
    ctx.fillText('——值班室', w - 20, 214)
    ctx.textAlign = 'left'
    // 折角阴影
    ctx.fillStyle = 'rgba(60,50,30,0.14)'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(26, 0)
    ctx.lineTo(0, 26)
    ctx.closePath()
    ctx.fill()
  })
}

// ---------- #003B 序章贴图 ----------

// 2022 年 8 月挂历（2022-08-01 为星期一）
export function calendar2022Texture() {
  return canvasTexture(256, 380, (ctx, w, h) => {
    ctx.fillStyle = '#f0e8d2'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#8e2f2a'
    ctx.fillRect(0, 0, w, 92)
    ctx.fillStyle = '#f5e9c8'
    ctx.textAlign = 'center'
    ctx.font = 'bold 34px "Ma Shan Zheng", serif'
    ctx.fillText('八月', w / 2, 54)
    ctx.font = '14px "SimSun", serif'
    ctx.fillText('二〇二二年', w / 2, 80)
    ctx.fillStyle = '#3a3222'
    ctx.font = 'bold 15px "SimSun", serif'
    const days = ['一', '二', '三', '四', '五', '六', '日']
    days.forEach((d, i) => ctx.fillText(d, 32 + i * 32, 124))
    // 2022-08-01 星期一：1 号落在第一列
    for (let day = 1; day <= 31; day++) {
      const idx = day - 1
      const col = idx % 7
      const row = Math.floor(idx / 7)
      const x = 32 + col * 32
      const y = 158 + row * 42
      ctx.fillStyle = col >= 5 ? '#8e2f2a' : '#3a3222'
      ctx.fillText(String(day), x, y)
      if (day === 16) {
        ctx.strokeStyle = '#8e2f2a'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(x, y - 5, 14, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    ctx.fillStyle = 'rgba(90,70,40,0.5)'
    ctx.font = '12px "SimSun", serif'
    ctx.fillText('北坡气象站 赠', w / 2, h - 18)
    noise(ctx, w, h, 400, 0.04)
  })
}

// 序章年报正面：站号 N1 北坡、观测员沈唯、表脚小字
export function reportFrontTexture2() {
  return canvasTexture(256, 340, (ctx, w, h) => {
    ctx.fillStyle = '#e6dcc0'
    ctx.fillRect(0, 0, w, h)
    // 泛黄与磨损
    const edge = ctx.createLinearGradient(0, 0, w, h)
    edge.addColorStop(0, 'rgba(120,96,56,0.22)')
    edge.addColorStop(0.25, 'rgba(120,96,56,0)')
    edge.addColorStop(0.8, 'rgba(120,96,56,0)')
    edge.addColorStop(1, 'rgba(110,86,48,0.26)')
    ctx.fillStyle = edge
    ctx.fillRect(0, 0, w, h)
    noise(ctx, w, h, 520, 0.04)
    ctx.strokeStyle = 'rgba(80,64,40,0.6)'
    ctx.lineWidth = 2
    ctx.strokeRect(8, 8, w - 16, h - 16)
    ctx.fillStyle = '#8e2f2a'
    ctx.textAlign = 'center'
    ctx.font = 'bold 16px "SimSun", serif'
    ctx.fillText('北坡气象观测站', w / 2, 34)
    ctx.fillStyle = '#3a2f1e'
    ctx.font = 'bold 14px "SimSun", serif'
    ctx.fillText('气 象 年 报 （ 摘 录 ）', w / 2, 56)
    ctx.strokeStyle = 'rgba(142,47,42,0.7)'
    ctx.beginPath()
    ctx.moveTo(w * 0.2, 66)
    ctx.lineTo(w * 0.8, 66)
    ctx.stroke()
    ctx.textAlign = 'left'
    ctx.font = '14px "SimSun", serif'
    const rows = [
      ['日　期', '2003 年 8 月 17 日'],
      ['站　号', 'N1 北坡'],
      ['天　气', '晴'],
      ['降水量', '0.0 毫米'],
      ['观测员', '沈唯'],
    ]
    let y = 100
    for (const [k, v] of rows) {
      ctx.fillStyle = '#5a4a30'
      ctx.fillText(k, 24, y)
      ctx.fillStyle = '#2a2216'
      ctx.fillText(v, 92, y)
      ctx.strokeStyle = 'rgba(90,74,48,0.35)'
      ctx.beginPath()
      ctx.moveTo(22, y + 10)
      ctx.lineTo(w - 22, y + 10)
      ctx.stroke()
      y += 34
    }
    // 印泥晕开
    ctx.strokeStyle = 'rgba(178,44,36,0.8)'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(196, 280, 26, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(178,44,36,0.75)'
    ctx.font = '11px serif'
    ctx.textAlign = 'center'
    ctx.fillText('北坡气象站', 196, 278)
    ctx.fillText('已 核', 196, 292)
    // 印泥晕到边上的淡红
    ctx.fillStyle = 'rgba(178,44,36,0.08)'
    ctx.beginPath()
    ctx.arc(186, 292, 40, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#5a4a30'
    ctx.font = '11px "SimSun", serif'
    ctx.textAlign = 'center'
    ctx.fillText('本站观测，附报另列', w / 2, h - 18)
  })
}

// 序章年报背面：压痕（无任何文字说明），左下角有一处不吻合的折角
export function reportBackTexture2() {
  return canvasTexture(256, 340, (ctx, w, h) => {
    ctx.fillStyle = '#c9bda0'
    ctx.fillRect(0, 0, w, h)
    noise(ctx, w, h, 700, 0.045)
    const x0 = 44
    const y0 = 60
    const x1 = w - 44
    const y1 = h - 96
    ctx.fillStyle = 'rgba(92,78,52,0.10)'
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
    ctx.strokeStyle = 'rgba(70,58,38,0.55)'
    ctx.lineWidth = 3
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0)
    const shade = ctx.createLinearGradient(0, y0, 0, y1)
    shade.addColorStop(0, 'rgba(120,104,72,0.16)')
    shade.addColorStop(0.55, 'rgba(140,124,92,0.10)')
    shade.addColorStop(1, 'rgba(90,76,50,0.18)')
    ctx.fillStyle = shade
    ctx.fillRect(x0 + 6, y0 + 6, x1 - x0 - 12, y1 - y0 - 12)
    ctx.fillStyle = 'rgba(150,138,106,0.2)'
    ctx.beginPath()
    ctx.ellipse(w / 2, y1 - 34, 60, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(60,50,32,0.5)'
    for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      ctx.beginPath()
      ctx.arc(px + 1, py + 1, 3, 0, Math.PI * 2)
      ctx.fill()
    }
    // 左下角不吻合的折角：一道斜折线 + 错位的三角形
    ctx.strokeStyle = 'rgba(70,58,38,0.55)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(14, h - 62)
    ctx.lineTo(62, h - 14)
    ctx.stroke()
    ctx.fillStyle = 'rgba(96,82,54,0.22)'
    ctx.beginPath()
    ctx.moveTo(14, h - 62)
    ctx.lineTo(14, h - 14)
    ctx.lineTo(62, h - 14)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(60,50,32,0.7)'
    ctx.beginPath()
    ctx.moveTo(14, h - 14)
    ctx.lineTo(62, h - 14)
    ctx.stroke()
  })
}

// 旧照片（正面）：积水里的女孩、模糊的公交车、水面映着红尾灯；女孩脸不可辨认
export function photoTexture() {
  return canvasTexture(320, 420, (ctx, w, h) => {
    // 相纸白边
    ctx.fillStyle = '#e9e2cf'
    ctx.fillRect(0, 0, w, h)
    const px = 16, py = 16, pw = w - 32, ph = h - 46
    // 画面底色：阴雨傍晚的蓝灰
    const sky = ctx.createLinearGradient(0, py, 0, py + ph * 0.5)
    sky.addColorStop(0, '#39434b')
    sky.addColorStop(1, '#5a666b')
    ctx.fillStyle = sky
    ctx.fillRect(px, py, pw, ph * 0.52)
    // 远处街屋剪影
    ctx.fillStyle = '#2b3338'
    const blds = [[0, 90, 74], [70, 70, 56], [128, 100, 82], [216, 66, 60], [268, 84, 70]]
    for (const [bx, bw, bh] of blds) {
      ctx.fillRect(px + bx * pw / 352, py + ph * 0.52 - bh, bw * pw / 352, bh)
    }
    // 亮窗
    ctx.fillStyle = '#c8a45c'
    ctx.fillRect(px + 30, py + 96, 8, 10)
    ctx.fillRect(px + 150, py + 70, 8, 10)
    ctx.fillRect(px + 250, py + 118, 8, 10)
    // 路面与积水
    const water = ctx.createLinearGradient(0, py + ph * 0.52, 0, py + ph)
    water.addColorStop(0, '#3d4a50')
    water.addColorStop(0.5, '#2c373d')
    water.addColorStop(1, '#1f282d')
    ctx.fillStyle = water
    ctx.fillRect(px, py + ph * 0.52, pw, ph * 0.48)
    // 公交车（模糊）
    ctx.save()
    ctx.filter = 'blur(2.5px)'
    ctx.fillStyle = '#31424c'
    ctx.beginPath()
    ctx.roundRect(px + 92, py + 150, 176, 96, 12)
    ctx.fill()
    ctx.fillStyle = '#1d262b'
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 106 + i * 30, py + 164, 22, 26)
    ctx.fillStyle = '#161c20'
    ctx.beginPath()
    ctx.arc(px + 130, py + 250, 17, 0, Math.PI * 2)
    ctx.arc(px + 236, py + 250, 17, 0, Math.PI * 2)
    ctx.fill()
    // 左尾灯（红）与胶布遮了一半
    ctx.fillStyle = '#a83226'
    ctx.beginPath()
    ctx.arc(px + 96, py + 222, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    // 水面倒影里的红尾灯
    ctx.fillStyle = 'rgba(190,60,44,0.55)'
    ctx.beginPath()
    ctx.ellipse(px + 100, py + 292, 8, 16, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(190,60,44,0.28)'
    ctx.beginPath()
    ctx.ellipse(px + 100, py + 310, 12, 22, 0, 0, Math.PI * 2)
    ctx.fill()
    // 积水里的女孩（背影，脸不可辨认）
    ctx.fillStyle = '#1c2328'
    ctx.beginPath()
    ctx.arc(px + 176, py + 208, 13, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(px + 160, py + 224)
    ctx.lineTo(px + 192, py + 224)
    ctx.lineTo(px + 202, py + 306)
    ctx.lineTo(px + 150, py + 306)
    ctx.closePath()
    ctx.fill()
    // 水纹与涟漪
    ctx.strokeStyle = 'rgba(180,196,204,0.28)'
    ctx.lineWidth = 1.5
    for (const [cx, cy, rx] of [[176, 310, 46], [176, 312, 30], [100, 300, 26], [240, 280, 30]]) {
      ctx.beginPath()
      ctx.ellipse(px + cx, py + cy, rx, rx * 0.28, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // 雨丝
    ctx.strokeStyle = 'rgba(210,220,226,0.16)'
    for (let i = 0; i < 46; i++) {
      const rx = px + Math.random() * pw
      const ry = py + Math.random() * ph * 0.7
      ctx.beginPath()
      ctx.moveTo(rx, ry)
      ctx.lineTo(rx - 4, ry + 14)
      ctx.stroke()
    }
    // 相纸旧痕
    noise(ctx, w, h, 380, 0.04)
    ctx.fillStyle = 'rgba(120,96,56,0.18)'
    ctx.fillRect(0, 0, w, 6)
    ctx.fillRect(0, h - 6, w, 6)
    ctx.fillStyle = 'rgba(90,76,48,0.5)'
    ctx.font = '12px "SimSun", serif'
    ctx.textAlign = 'right'
    ctx.fillText('临川 · 八月十七', w - 22, h - 12)
  })
}

// 磁带标签
export function cassetteTexture() {
  return canvasTexture(180, 112, (ctx, w, h) => {
    ctx.fillStyle = '#23211f'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#e6dcc2'
    ctx.fillRect(12, 12, w - 24, h - 24)
    ctx.strokeStyle = 'rgba(142,47,42,0.8)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(16, 16, w - 32, h - 32)
    ctx.fillStyle = '#2a2216'
    ctx.textAlign = 'center'
    ctx.font = 'bold 13px "SimSun", serif'
    ctx.fillText('2003.08.17', w / 2, 40)
    ctx.font = 'bold 14px "SimSun", serif'
    ctx.fillText('19:00　临川台', w / 2, 62)
    ctx.font = '11px "SimSun", serif'
    ctx.fillText('值班监听副本', w / 2, 84)
    // 两个卷轴孔
    ctx.fillStyle = '#23211f'
    ctx.beginPath()
    ctx.arc(56, 12, 6, 0, Math.PI * 2)
    ctx.arc(124, 12, 6, 0, Math.PI * 2)
    ctx.fill()
  })
}

// 分配板面板（三回路：监听 / 柜灯 / 排风）
export function boardTexture() {
  return canvasTexture(256, 300, (ctx, w, h) => {
    ctx.fillStyle = '#39443f'
    ctx.fillRect(0, 0, w, h)
    noise(ctx, w, h, 600, 0.05)
    ctx.strokeStyle = 'rgba(20,24,22,0.8)'
    ctx.lineWidth = 3
    ctx.strokeRect(6, 6, w - 12, h - 12)
    ctx.fillStyle = '#e6dcc2'
    ctx.textAlign = 'center'
    ctx.font = 'bold 16px "SimSun", serif'
    ctx.fillText('低压设备分配板', w / 2, 34)
    ctx.font = '12px "SimSun", serif'
    ctx.fillStyle = 'rgba(230,220,194,0.7)'
    ctx.fillText('封箱断开 · 值班恢复', w / 2, 54)
    const labels = ['监 听', '柜 灯', '排 风']
    labels.forEach((t, i) => {
      const y = 96 + i * 62
      ctx.fillStyle = 'rgba(16,20,18,0.85)'
      ctx.fillRect(34, y - 18, w - 68, 36)
      ctx.strokeStyle = 'rgba(200,190,160,0.5)'
      ctx.strokeRect(34, y - 18, w - 68, 36)
      ctx.fillStyle = '#e6dcc2'
      ctx.font = 'bold 15px "SimSun", serif'
      ctx.fillText(t, w / 2, y + 5)
    })
    // 四角螺丝
    ctx.fillStyle = '#8a9088'
    for (const [sx, sy] of [[16, 16], [w - 16, 16], [16, h - 16], [w - 16, h - 16]]) {
      ctx.beginPath()
      ctx.arc(sx, sy, 4, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

// 档案柜上的复听标记：刻度旁的红色缺口（透明底）
export function markTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, 64, 96)
  ctx.strokeStyle = '#a0352c'
  ctx.fillStyle = '#a0352c'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(8, 70)
  ctx.lineTo(56, 70)
  ctx.stroke()
  for (let i = 0; i <= 6; i++) {
    const x = 8 + i * 8
    ctx.beginPath()
    ctx.moveTo(x, 70)
    ctx.lineTo(x, i % 3 === 0 ? 58 : 64)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(44, 70)
  ctx.lineTo(39, 50)
  ctx.lineTo(49, 50)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(44, 50)
  ctx.lineTo(44, 82)
  ctx.stroke()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
