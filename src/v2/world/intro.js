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

// 电影化开场（26 秒）：
// 0–5.5 黑幕渐显推近窗户 → 5.5–8 贴近玻璃看雨痕与城市 → 8–12.2 转身到档案柜前停留
// → 12.2–13.5 推向柜体暗边，借深色遮挡剪切 → 13.5–16.2 停在门边红伞（第二个停留点）
// → 16.2–20.6 转向桌面年报，台灯两次短闪 → 20.6 电话铃响，转向电话，26 秒交还控制。
// 减弱动效模式：不做推向暗边的快速移动与闪灯，改用黑幕遮挡完成同一处剪切。
export class IntroCinematic {
  constructor({ camera, controls, audio, station, onVeil, onDone, getMotion }) {
    this.camera = camera
    this.controls = controls
    this.audio = audio
    this.station = station
    this.onVeil = onVeil || (() => {})
    this.onDone = onDone || (() => {})
    this.getMotion = getMotion || (() => 'full')
    this.total = 26
    this.cutTime = 13.5
    this.cuts = [this.cutTime]
    this.time = 0
    this.active = false
    this.finished = false
    this.bell1 = false
    this.bell2 = false
    this.keys = [
      { t: 0, pos: v(1.7, 2.1, 1.35), look: v(0.4, 1.5, -1.8) },
      { t: 2.5, pos: v(1.05, 1.86, 0.92), look: v(0.42, 1.55, -1.8) },
      { t: 5.5, pos: v(0.48, 1.62, -0.52), look: v(0.52, 1.4, -5) },
      { t: 8, pos: v(0.6, 1.6, -0.72), look: v(0.8, 1.2, -6) },
      { t: 10.2, pos: v(-1.05, 1.58, -0.15), look: v(-2.75, 1.15, -1.25) },
      { t: 12.2, pos: v(-1.35, 1.56, 0.02), look: v(-2.75, 1.14, -1.25) },
      { t: 13.5, pos: v(-2.33, 1.26, -0.84), look: v(-2.8, 1.1, -1.2) },
      { t: 13.5, cut: true, pos: v(1.9, 1.5, 0.6), look: v(3.22, 1.12, 1.38) },
      { t: 16.2, pos: v(1.72, 1.5, 0.48), look: v(3.22, 1.12, 1.38) },
      { t: 18.6, pos: v(1.42, 1.5, -0.22), look: v(1.62, 0.88, -1.04) },
      { t: 20.6, pos: v(1.5, 1.46, -0.3), look: v(1.62, 0.86, -1.02) },
      { t: 23.2, pos: v(2.0, 1.6, -0.38), look: v(2.2, 0.94, -1.3) },
      { t: 26, pos: v(2.15, 1.62, -0.4), look: v(2.2, 0.94, -1.3) },
    ]
    // 在 cut 处断开分段，避免跨切口插值
    this.segments = []
    let current = []
    for (const key of this.keys) {
      if (key.cut && current.length) {
        this.segments.push(current)
        current = []
      }
      current.push(key)
    }
    if (current.length) this.segments.push(current)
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

  segmentAt(t) {
    const tc = Math.min(Math.max(t, 0), this.total)
    let seg = this.segments[this.segments.length - 1]
    for (const s of this.segments) {
      if (tc >= s[0].t && tc <= s[s.length - 1].t) {
        seg = s
        break
      }
    }
    return seg
  }

  // 供测试与调试采样：某时刻的相机位置与注视点
  samplePose(t) {
    const tc = Math.min(Math.max(t, 0), this.total)
    const seg = this.segmentAt(tc)
    return {
      pos: sample(seg, k => k.pos, tc),
      look: sample(seg, k => k.look, tc),
    }
  }

  update(dt) {
    if (!this.active) return
    this.time += dt
    const t = this.time
    const reduced = this.getMotion() === 'reduced'
    // 电话铃：20.6s 与 22.4s 各响一次，听筒在搁叉上震动
    if (!this.bell1 && t >= 20.6) {
      this.bell1 = true
      this.audio?.bell?.(1.1)
      this.station.ringPhone(1.1)
    }
    if (!this.bell2 && t >= 22.4) {
      this.bell2 = true
      this.audio?.bell?.(1.1)
      this.station.ringPhone(1.1)
    }
    // 台灯接触不良：两次短闪（减弱动效模式不做闪灯）
    if (!reduced && t >= 16.9 && t < 18.5) {
      const flick = (t > 16.9 && t < 17.3) || (t > 18.15 && t < 18.4)
      this.station.setLampLevel(flick ? (Math.sin(t * 58) > 0 ? 0.3 : 1.5) : 1)
    } else if (t >= 15) {
      this.station.setLampLevel(1)
    }
    this.apply(t)
    if (t >= this.total) this.finish()
  }

  apply(t) {
    const tc = Math.min(t, this.total)
    const reduced = this.getMotion() === 'reduced'
    const seg = this.segmentAt(tc)
    // 减弱动效：切柜镜头不做推向暗边的移动，停在柜前用黑幕遮挡切口
    let sampleT = tc
    if (reduced && tc > 12.2 && tc < this.cutTime) sampleT = 12.2
    const pos = sample(seg, k => k.pos, sampleT)
    const look = sample(seg, k => k.look, sampleT)
    this.camera.position.copy(pos)
    this.camera.lookAt(look)
    let veil = t < 1.8 ? 1 - smooth(0, 1.8, t) : 0
    if (reduced) {
      if (t >= 12.3 && t <= this.cutTime) veil = Math.max(veil, smooth(12.3, 13.2, t))
      else if (t > this.cutTime && t < 14.4) veil = Math.max(veil, 1 - smooth(13.5, 14.4, t))
    }
    this.onVeil(veil)
  }
}
