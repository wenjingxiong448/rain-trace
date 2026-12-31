import * as THREE from 'three'

// 第二段演出（12–18 秒目标，本实现 14 秒）：与旧相片同构图的实时 3D 局部场景——
// 积水街道、模糊的公交车与红尾灯倒影、积水里的女孩背影；车身轻动、轮胎带水、远处一声下车铃。
// 不展示车号、线路、司机、女孩姓名与雨的真实来源；画面只作「证据重构 · 地点待核」。
export class ReconstructScene {
  constructor({ onPhase, onBell, onDone }) {
    this.onPhase = onPhase || (() => {})
    this.onBell = onBell || (() => {})
    this.onDone = onDone || (() => {})
    this.total = 14
    this.time = 0
    this.active = false
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x2e3f4a)
    this.scene.fog = new THREE.FogExp2(0x2e3f4a, 0.035)
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.05, 80)
    this.build()
  }

  build() {
    const s = this.scene
    s.add(new THREE.HemisphereLight(0x9fb4c4, 0x2a343a, 0.95))
    const back = new THREE.DirectionalLight(0xb8c8d8, 1.1)
    back.position.set(-4, 6, -10)
    s.add(back)
    const fill = new THREE.DirectionalLight(0xc8d6e0, 0.7)
    fill.position.set(2.5, 4, 1.5)
    s.add(fill)
    const street = new THREE.PointLight(0xffd9a0, 26, 16, 1.8)
    street.position.set(-4.5, 3.4, -4.6)
    s.add(street)
    const rim = new THREE.PointLight(0x8fb0c8, 10, 12, 1.8)
    rim.position.set(1.5, 2.2, -2.5)
    s.add(rim)
    // 积水路面
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshStandardMaterial({ color: 0x2e4450, roughness: 0.18, metalness: 0.45 }),
    )
    water.rotation.x = -Math.PI / 2
    s.add(water)
    // 街屋剪影
    const dark = new THREE.MeshStandardMaterial({ color: 0x37444e, roughness: 0.95 })
    for (const [bx, bw, bh, bz] of [[-9, 4, 5, -14], [-4, 3.4, 4, -15], [1.5, 4, 6, -14.5], [7, 3.6, 4.4, -14], [12, 4, 5.4, -15]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 3), dark)
      b.position.set(bx, bh / 2, bz)
      s.add(b)
    }
    // 一盏远处暖窗
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), new THREE.MeshBasicMaterial({ color: 0xd8a45c }))
    win.position.set(-3.2, 2.4, -12.95)
    s.add(win)
    // 公交车（侧面朝镜头，车尾在左）
    const bus = new THREE.Group()
    bus.position.set(-1.2, 0, -6.2)
    const busMat = new THREE.MeshStandardMaterial({ color: 0x4e6675, roughness: 0.55, metalness: 0.2 })
    const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.5, 2.3), busMat)
    body.position.y = 1.75
    bus.add(body)
    const winMat = new THREE.MeshStandardMaterial({ color: 0x1c2a32, roughness: 0.3, metalness: 0.4 })
    for (let i = 0; i < 6; i++) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.05), winMat)
      w.position.set(-2.4 + i * 0.95, 2.25, 1.17)
      bus.add(w)
    }
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x101416, roughness: 0.9 })
    for (const wx of [-1.9, 1.9]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.3, 18), wheelMat)
      wheel.rotation.x = Math.PI / 2
      wheel.position.set(wx, 0.52, 1.05)
      bus.add(wheel)
    }
    // 左尾灯（红）与半截白胶布
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xff5a3a, emissive: 0xff3a22, emissiveIntensity: 1.2 })
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.1), tailMat)
    tail.position.set(-3.12, 1.28, 0.9)
    bus.add(tail)
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.11), new THREE.MeshStandardMaterial({ color: 0xe8e4d6, roughness: 0.8 }))
    tape.position.set(-3.12, 1.36, 0.905)
    bus.add(tape)
    s.add(bus)
    // 水面里的红尾灯倒影
    const reflMat = new THREE.MeshBasicMaterial({ color: 0xff5a36, transparent: true, opacity: 0.0 })
    const refl = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 3.4), reflMat)
    refl.rotation.x = -Math.PI / 2
    refl.position.set(-4.3, 0.012, -5.3)
    s.add(refl)
    // 积水里的女孩（背影剪影，脸不可辨认）
    const girl = new THREE.Group()
    girl.position.set(-0.4, 0, -4.6)
    const gMat = new THREE.MeshStandardMaterial({ color: 0x27323a, roughness: 0.9 })
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), gMat)
    head.position.y = 1.24
    girl.add(head)
    const hair = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 10), gMat)
    hair.position.y = 1.16
    hair.rotation.x = Math.PI
    girl.add(hair)
    const dress = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.3, 0.72, 12), gMat)
    dress.position.y = 0.74
    girl.add(dress)
    for (const lx of [-0.08, 0.08]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.62, 8), gMat)
      leg.position.set(lx, 0.3, 0)
      girl.add(leg)
    }
    s.add(girl)
    // 雨丝
    const rainGeo = new THREE.BufferGeometry()
    const rainPos = new Float32Array(500 * 6)
    for (let i = 0; i < 500; i++) {
      const x = -8 + Math.random() * 16
      const y = Math.random() * 7
      const z = -12 + Math.random() * 10
      const j = i * 6
      rainPos[j] = x; rainPos[j + 1] = y; rainPos[j + 2] = z
      rainPos[j + 3] = x - 0.03; rainPos[j + 4] = y + 0.32; rainPos[j + 5] = z
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
    this.rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9ab4c2, transparent: true, opacity: 0.22 }))
    s.add(this.rain)
    // 涟漪环
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x9fc0d0, transparent: true, opacity: 0 })
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 40), ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(-0.5, 0.02, -3.2)
    s.add(ring)
    // 车轮水花（小片）
    const splashMat = new THREE.MeshBasicMaterial({ color: 0xcfe0ea, transparent: true, opacity: 0 })
    const splash = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5), splashMat)
    splash.position.set(-2.2, 0.3, -5.0)
    s.add(splash)

    this.bus = bus
    this.tail = tail
    this.tailMat = tailMat
    this.refl = refl
    this.reflMat = reflMat
    this.ring = ring
    this.ringMat = ringMat
    this.splash = splash
    this.splashMat = splashMat
    this.girl = girl
  }

  start() {
    this.active = true
    this.time = 0
    this.bellFired = false
    this.phase = null
    this.busX = -1.4
    this.reflMat.opacity = 0
    this.tailMat.emissiveIntensity = 1.2
    this.update(0)
  }

  stop() {
    this.active = false
    this.onPhase(null)
  }

  update(dt) {
    if (!this.active) return
    this.time += dt
    const t = this.time
    // 相机：先贴近水面，再缓缓抬起看向公交车与女孩
    const k = Math.min(1, t / this.total)
    const ease = k * k * (3 - 2 * k)
    this.camera.position.set(
      0.35 - ease * 0.12,
      0.75 + ease * 0.5,
      -1.2 - ease * 1.5,
    )
    this.camera.lookAt(0.05 - ease * 0.2, 0.95 + ease * 0.35, -4.8)
    // 红尾灯倒影先亮起，尾灯随后变亮
    const glow = Math.min(1, Math.max(0, (t - 1.2) / 2.4))
    this.reflMat.opacity = glow * 0.8
    this.tailMat.emissiveIntensity = 1.2 + glow * 2.4
    // 涟漪扩散
    const rk = Math.max(0, (t - 0.6) / 3.4)
    this.ring.scale.setScalar(1 + rk * 26)
    this.ringMat.opacity = rk > 0 && rk < 1 ? (1 - rk) * 0.75 : 0
    // 车身轻动、轮胎带水
    const move = Math.max(0, t - 4.5)
    this.busX = -1.4 + Math.min(move * 0.16, 1.6)
    this.bus.position.x = this.busX
    this.refl.position.x = -4.3 + (this.busX + 1.4)
    this.splashMat.opacity = move > 0 ? 0.5 + Math.sin(t * 9) * 0.2 : 0
    this.splash.position.x = this.busX - 1.9
    this.girl.position.x = -0.4 + ease * 0.12
    // 雨丝缓慢下落
    const pos = this.rain.geometry.attributes.position
    for (let i = 0; i < 500; i++) {
      const j = i * 6
      let y = pos.array[j + 1] - dt * 6
      if (y < 0) y = 7
      pos.array[j + 1] = y
      pos.array[j + 4] = y + 0.32
    }
    pos.needsUpdate = true
    // 远处一声下车铃
    if (!this.bellFired && t >= 8.2) {
      this.bellFired = true
      this.onBell()
    }
    // 阶段文字
    const phase = t < 4.6 ? 'recon' : t > 10.8 ? 'chapter' : null
    if (phase !== this.phase) {
      this.phase = phase
      this.onPhase(phase)
    }
    if (t >= this.total) {
      this.active = false
      this.onDone()
    }
  }

  render(renderer, mainCamera) {
    if (this.camera.aspect !== mainCamera.aspect) {
      this.camera.aspect = mainCamera.aspect
      this.camera.updateProjectionMatrix()
    }
    renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.scene.traverse(obj => {
      obj.geometry?.dispose?.()
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        for (const m of mats) m.dispose()
      }
    })
  }
}
