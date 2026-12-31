import * as THREE from 'three'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const smooth = (a, b, t) => {
  const x = Math.min(Math.max((t - a) / (b - a), 0), 1)
  return x * x * (3 - 2 * x)
}

// 非均匀关键帧三次 Hermite 采样：速度连续、无瞬移。
function sample(keys, pick, t) {
  const last = keys.length - 1
  if (t <= keys[0].t) return pick(keys[0]).clone()
  if (t >= keys[last].t) return pick(keys[last]).clone()
  let i = 0
  while (i < last && t > keys[i + 1].t) i++
  const k1 = keys[i]
  const k2 = keys[i + 1]
  const k0 = keys[Math.max(i - 1, 0)]
  const k3 = keys[Math.min(i + 2, last)]
  const p0 = pick(k0)
  const p1 = pick(k1)
  const p2 = pick(k2)
  const p3 = pick(k3)
  const dt = k2.t - k1.t
  const s = (t - k1.t) / dt
  const m1 = p2.clone().sub(p0).multiplyScalar(dt / Math.max(k2.t - k0.t, 1e-6))
  const m2 = p3.clone().sub(p1).multiplyScalar(dt / Math.max(k3.t - k1.t, 1e-6))
  const s2 = s * s
  const s3 = s2 * s
  return p1.clone().multiplyScalar(2 * s3 - 3 * s2 + 1)
    .add(m1.multiplyScalar(s3 - 2 * s2 + s))
    .add(p2.clone().multiplyScalar(-2 * s3 + 3 * s2))
    .add(m2.multiplyScalar(s3 - s2))
}

// 电影化开场（约 26 秒）：
// 0–5 黑屏渐显窗影 → 5–10 贴近玻璃看雨痕与城市 → 10–15 转身扫过档案柜与红伞
// → 15–20 台灯闪烁、镜头落在年报 → 20–26 电话铃响、转向电话后交还控制。
export class IntroCinematic {
  constructor({ camera, controls, audio, station, onVeil, onDone }) {
    this.camera = camera
    this.controls = controls
    this.audio = audio
    this.station = station
    this.onVeil = onVeil || (() => {})
    this.onDone = onDone || (() => {})
    this.total = 26
    this.time = 0
    this.active = false
    this.finished = false
    this.bell1 = false
    this.bell2 = false
    this.keys = [
      { t: 0, pos: v(1.7, 2.1, 1.35), look: v(0.4, 1.5, -1.8) },
      { t: 2.5, pos: v(1.0, 1.85, 0.9), look: v(0.4, 1.55, -1.8) },
      { t: 5, pos: v(0.45, 1.62, -0.55), look: v(0.5, 1.4, -5) },
      { t: 7.5, pos: v(0.58, 1.6, -0.74), look: v(0.75, 1.2, -6) },
      { t: 10, pos: v(0.35, 1.58, -0.5), look: v(-1.6, 1.25, -1.6) },
      { t: 12.5, pos: v(-1.5, 1.55, 0.3), look: v(-2.75, 1.12, -1.25) },
      { t: 15, pos: v(-0.5, 1.58, 0.35), look: v(3.2, 1.05, 1.35) },
      { t: 17.5, pos: v(1.3, 1.52, -0.05), look: v(1.6, 0.95, -1.1) },
      { t: 20, pos: v(1.5, 1.48, -0.32), look: v(1.62, 0.86, -1.02) },
      { t: 23, pos: v(2.0, 1.6, -0.38), look: v(2.2, 0.94, -1.3) },
      { t: 26, pos: v(2.15, 1.62, -0.4), look: v(2.2, 0.94, -1.3) },
    ]
  }

  start() {
    if (this.active) return
    this.active = true
    this.finished = false
    this.time = 0
    this.bell1 = false
    this.bell2 = false
    this.onVeil(1)
    this.apply(0)
  }

  // 跳过：直接到达终态——灯恢复正常、玩家站到电话前，场景状态与自然看完一致。
  skip() {
    if (!this.active) return
    this.finish()
  }

  stop() {
    this.active = false
    this.onVeil(0)
  }

  finish() {
    if (!this.active) return
    this.active = false
    this.finished = true
    this.station.setLampLevel(1)
    const end = this.keys[this.keys.length - 1]
    this.onVeil(0)
    this.controls.place(end.pos, end.look)
    this.onDone()
  }

  update(dt) {
    if (!this.active) return
    this.time += dt
    const t = this.time
    // 电话铃：20s 与 21.9s 各响一次，听筒在搁叉上震动
    if (!this.bell1 && t >= 20) {
      this.bell1 = true
      this.audio?.bell?.(1.1)
      this.station.ringPhone(1.1)
    }
    if (!this.bell2 && t >= 21.9) {
      this.bell2 = true
      this.audio?.bell?.(1.1)
      this.station.ringPhone(1.1)
    }
    // 台灯接触不良：15–20 秒间闪两小段
    if (t >= 15 && t < 19.6) {
      const local = t - 15
      const flick = (local > 0.2 && local < 0.75) || (local > 2.6 && local < 3.1)
      this.station.setLampLevel(flick ? (Math.sin(t * 58) > 0 ? 0.3 : 1.5) : 1)
    }
    this.apply(t)
    if (t >= this.total) this.finish()
  }

  apply(t) {
    const clamped = Math.min(t, this.total)
    const pos = sample(this.keys, k => k.pos, clamped)
    const look = sample(this.keys, k => k.look, clamped)
    this.camera.position.copy(pos)
    this.camera.lookAt(look)
    // 黑幕：0–1.8 秒由全黑渐出窗户轮廓
    const veil = t < 1.8 ? 1 - smooth(0, 1.8, t) : 0
    this.onVeil(veil)
  }
}
