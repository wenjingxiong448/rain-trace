// Paint once at a fixed pixel density. The moving rain and ripples use a separate pass.
export function paintRiver(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  let seed = 817
  const rnd = n => (seed = seed * 16807 % 2147483647) / 2147483647 * n
  const rect = (x, y, a, b, color) => {
    c.fillStyle = color
    c.fillRect(Math.floor(x), Math.floor(y), Math.ceil(a), Math.ceil(b))
  }
  const line = (x, y, u, v, color, size = 1) => {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x - u), Math.abs(y - v))))
    for (let i = 0; i <= steps; i++) rect(x + (u - x) * i / steps, y + (v - y) * i / steps, size, size, color)
  }
  function fade(a, b, stops) {
    const grad = c.createLinearGradient(0, a, 0, b)
    stops.forEach((color, i) => grad.addColorStop(i / (stops.length - 1), color))
    rect(0, a, w, b - a, grad)
  }
  const shore = Math.floor(h * .62)
  const focal = Math.floor(w * (w < h ? .68 : .707))
  const ground = h - 34
  const ink = '#08191f', dark = '#0d222a'
  fade(0, shore, ['#0c202b', '#2d5361', '#77a5a6', '#b9d0c1'])
  // Stepped banks of low, broken cloud.
  for (let i = 0; i < 180; i++) {
    const x = rnd(w), y = rnd(shore * .66), size = rnd(42)
    const color = rnd(1) < .6 ? '#081b2912' : '#b8e2dd0c'
    for (let j = 0; j < 18; j++) {
      const u = rnd(2) - 1
      rect(x + size * u, y + u * size * .12 + rnd(7), size * (1 - u * u) + 3, rnd(4), color)
    }
  }
  for (let i = 0; i < 3; i++) {
    let y = 0
    for (let x = 0; x < w; x++) {
      y = y * .95 + rnd(2.5) - 1.25
      const base = shore - (51 - i * 17) * (1 + .46 * Math.sin(.021 * x + i) + .18 * Math.cos(.05 * x - i))
      rect(x, base + y, 1, shore - base - y, ['#52798573', '#37627382', '#30505c85'][i])
    }
  }
  const skyline = (base, scale, wall, side, lit) => {
    for (let x = -6; x < w;) {
      const width = Math.floor(4 + rnd(14) * scale)
      const top = base - 5 - Math.floor(rnd(20) * scale + (rnd(1) < .12 ? rnd(18) : 0))
      rect(x, top, width, base - top, wall)
      rect(x, top, width / 4, base - top, side)
      rect(x - 1, top - 1, width + 2, 1, side)
      rect(x + 1, top - 3, width / 3, 3, side)
      if (rnd(1) < .45) rect(x + 4, top - rnd(14), 1, 14, side)
      for (let u = x + 2; u < x + width - 1; u += 3) {
        for (let y = top + 2; y < base - 1; y += 4) {
          if (rnd(1) < .32) rect(u, y, 1 + rnd(1), 1, rnd(1) < .38 ? lit : '#9ec2b341')
        }
      }
      x += width + Math.floor(rnd(3))
    }
  }
  skyline(shore, 1.2, '#486c76', '#406370', '#cecc9b')
  fade(shore - 52, shore, ['#8fcace00', '#9dc7c5a6'])
  skyline(shore, .55, '#284750', '#213e48', '#f7c477')
  const crane = (x, y, side) => {
    const frame = '#233d46'
    line(x, y, x - 4, shore, frame, 2)
    line(x, y, x + 4, shore, frame, 2)
    line(x - 16 * side, y, x + 35 * side, y - 6, frame, 2)
    line(x - 16 * side, y, x, y - 12, frame)
    line(x, y - 12, x + 35 * side, y - 6, frame)
    rect(x, y - 12, 1, 12, frame)
    rect(x + 28 * side, y - 4, 1, 14, frame)
    rect(x - 4, y, 8, 5, frame)
    rect(x + 1, y + 1, 3, 2, '#e0bb80')
  }
  crane(focal - 106, shore - 41, 1)
  crane(focal + 85, shore - 46, -1)
  const tower = focal + 22, lamp = shore - Math.min(90, Math.floor(h * .3))
  for (let y = lamp + 9; y < shore; y++) {
    const r = 6 + (y - lamp - 9) / 15
    rect(tower - r, y, 2 * r, 1, '#223a43')
    rect(tower - r + 1, y, r, 1, y > lamp + 32 && y < lamp + 45 ? '#643f39' : '#728f8c')
    rect(tower - r, y, 2, 1, '#abc1a8')
    if ((y - lamp) % 19 < 5) rect(tower - 4, y, 2, 1, '#1a303a')
  }
  rect(tower - 10, lamp + 7, 21, 3, dark)
  rect(tower - 6, lamp - 4, 13, 11, dark)
  for (let y = 0; y < 6; y++) rect(tower - 8 + y, lamp - 5 - y, 17 - y * 2, 1, '#142832')
  rect(tower, lamp - 19, 1, 10, dark)
  rect(tower, lamp - 20, 1, 2, '#ff6745')
  for (let i = -10; i <= 10; i += 4) rect(tower + i, lamp + 2, 1, 5, dark)
  rect(tower - 10, lamp + 2, 21, 1, dark)
  for (let x = 0; x < 156; x++) {
    const size = 2 + x * .17
    rect(tower - x, lamp - size + x * .08, 1, size * 2, `rgba(255,231,168,${.36 * (1 - x / 156) ** 1.4})`)
  }
  for (let i = -5; i <= 3; i += 4) rect(tower + i, lamp - 3, 3, 7, '#ffdd91')
  rect(tower - 4, lamp - 2, 7, 4, '#fffad2')
  rect(0, shore - 4, w, 6, dark)
  for (let x = 0; x < w; x += 12) {
    rect(x, shore - 5, 2, 1, rnd(1) < .7 ? '#f9ab65' : '#fcd79d')
  }
  fade(shore, h, ['#456a72', '#244757', '#112936', ink])
  for (let i = 0; i < w * 9; i++) {
    const x = rnd(w), y = rnd(ground - shore + 3)
    rect(x, y + shore, rnd(3 + y * .18), 1, rnd(1) < .5 ? '#b4e4dc24' : '#071c303a')
  }
  for (let x = 0; x < w; x += 12) {
    const reach = 9 + rnd(40)
    for (let j = 0; j < 35; j++) {
      const y = rnd(1) ** 2 * reach
      rect(x - 1 + (rnd(1) - .6) * (.46 * y + 3), y + shore, rnd(3 + y * .12), 1, `rgba(255,183,94,${.68 * (1 - y / reach)})`)
    }
  }
  return { canvas, c, focal, tower, lamp, ground, shore, line, rect, rnd, ink, dark }
}
