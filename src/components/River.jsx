import { useEffect, useRef } from 'react'
import { paintRiver } from './river.js'

function scene(w, h) {
  const layer = paintRiver(w, h)
  const { focal: x, ground: g, rect, line, rnd, ink, dark } = layer
  // The two drooping wires meet at the old telegraph pole.
  const pole = Math.floor(w * .942)
  for (const [start, height, sag] of [[.4, 30, 22], [.47, 34, 38], [.65, 29, 16]]) {
    for (let i = Math.floor(w * start); i < w; i++) {
      const t = (i - w * start) / (pole - w * start)
      const v = (1 - t) * -12 + height * t + sag * t * (1 - t) * 4
      rect(i, v, 1, 1, ink)
    }
  }
  rect(pole - 3, 13, 6, g - 13, ink)
  rect(pole - 4, 13, 1, g - 13, '#33434a')
  for (let j = 0; j < 2; j++) {
    rect(pole - 16, 23 + j * 13, 32, 3, ink)
    for (const d of [-12, -7, 8, 12]) rect(pole + d, 19 + j * 13, 2, 5, ink)
  }
  rect(pole - 6, 94, 10, 17, dark)
  rect(pole - 6, 99, 10, 1, '#536060')
  for (let i = 0; i < 30; i++) {
    const u = pole + rnd(w - pole + 20) - 6
    const v = g - rnd(100)
    line(u, v, w, g - 20, dark)
    for (let j = 0; j < 50; j++) rect(u + rnd(24) - 12, v + rnd(16), 3, 2, ink)
  }
  rect(0, g, w, h - g, ink)
  rect(0, g + 2, w, 15, '#244352')
  for (let j = 0; j < w * 2; j++) {
    rect(rnd(w), g + 1 + rnd(19), rnd(24), rnd(1.4), rnd(1) < .8 ? '#071821bb' : '#6998a04a')
  }
  rect(0, g - 22, w, 2, ink)
  rect(0, g - 23, w, 1, '#728782')
  rect(0, g - 9, w, 1, ink)
  for (let u = x - 28; u < w; u += 55) rail(u)
  for (let u = x - 83; u > -3; u -= 55) rail(u)
  function rail(u) {
    rect(u, g - 24, 3, 24, ink)
    rect(u - 1, g - 25, 5, 2, ink)
    rect(u - 1, g - 25, 5, 1, '#698582')
    rect(u - 1, g - 4, 5, 4, ink)
    rect(u, g, 3, 8, '#04101b99')
  }
  // The last passenger, seen from behind.
  const black = '#071119'
  for (const dx of [-4, 2]) {
    rect(x + dx, g - 21, 3, 22, black)
    rect(x + dx - 1, g, 5, 2, black)
    rect(x + dx, g + 2, 3, 12, '#07131a99')
  }
  rect(x - 5, g - 51, 11, 14, black)
  rect(x - 4, g - 40, 8, 5, '#5b352e')
  for (let i = 0; i < 28; i++) {
    const d = i < 4 ? 4 + i : 7 + (i - 4) / 7
    rect(x - d, g - 38 + i, 2 * d, 1, black)
    rect(x - d, g - 38 + i, 1, 1, '#426068')
    rect(x - d + 3, g - 38 + i, 2, 1, '#122630')
  }
  line(x + 5, g - 52, x + 8, g - 26, '#392724')
  rect(x - 2, g - 68, 1, 4, black)
  for (let i = -28; i <= 28; i++) {
    const high = Math.round(16 * Math.sqrt(1 - (i / 28) ** 2))
    const edge = Math.round(2 * Math.abs(Math.sin((i + 28) / 14 * Math.PI)))
    const top = g - 48 - high
    rect(x + i - 2, top, 1, high - edge + 1, i < -15 ? '#ff5637' : i < 4 ? '#e53122' : i < 18 ? '#c9211e' : '#8f181a')
    rect(x + i - 2, top, 1, 1, i < 10 ? '#ff9262' : '#ee462a')
    rect(x + i - 2, g - 48 - edge, 1, 2, '#671923')
    if (rnd(1) < .3) rect(x + i - 2, top + 1, 1, 1, '#ffe5bf')
  }
  for (let i = 0; i < 40; i++) rect(x + rnd(40) - 24, g + 13 + rnd(12), rnd(10), 1, '#b330234f')
  return layer
}

export default function River({ motion = true }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext('2d')
    let request, last = -100
    function resize() {
      cancelAnimationFrame(request)
      const ratio = canvas.clientWidth / canvas.clientHeight
      const h = canvas.height = ratio < .9 ? 388 : 308
      const w = canvas.width = Math.max(160, Math.min(1100, Math.round(h * ratio)))
      const layer = scene(w, h)
      const { rnd, shore, ground, lamp, tower } = layer
      const drops = Array.from({ length: w * 1.5 }, () => [rnd(w), rnd(h), 1 + rnd(2.5)])
      function draw(t) {
        if (motion) request = requestAnimationFrame(draw)
        if (t - last < 40 && t !== 0) return
        last = t
        ctx.drawImage(layer.canvas, 0, 0)
        ctx.fillStyle = `rgba(255,241,167,${.06 + .05 * Math.cos(t * .002)})`
        for (let i = 20; i > 3; i -= 3) ctx.fillRect(tower - i, lamp - i, 2 * i, 2 * i)
        ctx.strokeStyle = '#d6fbff43'
        ctx.lineWidth = .48
        ctx.beginPath()
        for (const [u, v, s] of drops) {
          const y = (v + t * .078 * s) % h
          const x = (u + w - .24 * y) % w
          ctx.moveTo(x, y)
          ctx.lineTo(x - s * .7, y + s * 3)
          if (v > shore && v < ground && y < 78) {
            ctx.moveTo(u - y / 16, v)
            ctx.lineTo(u + y / 16, v)
          }
        }
        ctx.stroke()
      }
      draw(0)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    return () => { observer.disconnect(); cancelAnimationFrame(request) }
  }, [motion])
  return <canvas className="river" ref={ref} aria-hidden="true" />
}
