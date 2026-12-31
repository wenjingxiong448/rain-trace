import * as THREE from 'three'

// 窗外雨幕：线段雨丝 + 随机闪电。区域覆盖窗前到远景。
const REGION = { x0: -4.2, x1: 4.8, y0: 0, y1: 3.8, z0: -5.8, z1: -2.2 }

export class RainSystem {
  constructor(scene, preset, { lightning, onThunder } = {}) {
    this.scene = scene
    this.lightning = lightning || null
    this.onThunder = onThunder || null
    this.lightningEnabled = true
    this.flashLevel = 0
    this.thunderDelay = -1
    this.group = new THREE.Group()
    scene.add(this.group)
    this.nextFlash = 5 + Math.random() * 8
    this.flashT = 0
    this.drops = []
    this.build(preset)
  }

  setLightningEnabled(enabled) {
    this.lightningEnabled = enabled
    if (!enabled) {
      this.flashT = 0
      this.thunderDelay = -1
      if (this.lightning) this.lightning.intensity = 0
      this.flashLevel = 0
    }
  }

  build(preset) {
    if (this.lines) {
      this.group.remove(this.lines)
      this.lines.geometry.dispose()
      this.lines.material.dispose()
    }
    this.count = preset.rainCount
    this.drops = []
    for (let i = 0; i < this.count; i++) {
      this.drops.push({ ...this.spawn(), y: REGION.y0 + Math.random() * (REGION.y1 - REGION.y0) })
    }
    this.positions = new Float32Array(this.count * 6)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.material = new THREE.LineBasicMaterial({ color: 0x9ab4c2, transparent: true, opacity: 0.22 })
    this.lines = new THREE.LineSegments(geometry, this.material)
    this.lines.frustumCulled = false
    this.group.add(this.lines)
  }

  spawn() {
    return {
      x: REGION.x0 + Math.random() * (REGION.x1 - REGION.x0),
      y: REGION.y1,
      z: REGION.z0 + Math.random() * (REGION.z1 - REGION.z0),
      speed: 5.5 + Math.random() * 3.5,
      len: 0.22 + Math.random() * 0.2,
    }
  }

  update(dt) {
    const pos = this.positions
    const drops = this.drops
    for (let i = 0; i < drops.length; i++) {
      const drop = drops[i]
      drop.y -= drop.speed * dt
      drop.x += dt * 0.55 // 风向漂移
      if (drop.y < REGION.y0 || drop.x > REGION.x1) {
        Object.assign(drop, this.spawn())
      }
      const j = i * 6
      pos[j] = drop.x
      pos[j + 1] = drop.y
      pos[j + 2] = drop.z
      pos[j + 3] = drop.x + 0.045
      pos[j + 4] = drop.y + drop.len
      pos[j + 5] = drop.z
    }
    this.lines.geometry.attributes.position.needsUpdate = true
    this.stepFlash(dt)
  }

  // 闪电：双脉冲渐隐；雷声按「距离」延迟 0.7～2.6 秒出现。
  stepFlash(dt) {
    if (!this.lightningEnabled) return
    const light = this.lightning
    if (this.flashT > 0) {
      this.flashT -= dt
      const k = Math.max(this.flashT, 0) / 0.55
      this.flashLevel = Math.abs(Math.sin(this.flashT * 26)) * k
      light.intensity = this.flashLevel * 7
      if (this.thunderDelay > 0) {
        this.thunderDelay -= dt
        if (this.thunderDelay <= 0) this.onThunder?.()
      }
    } else {
      this.flashLevel = 0
      light.intensity = 0
      this.nextFlash -= dt
      if (this.nextFlash <= 0) {
        this.flashT = 0.55
        this.thunderDelay = 0.7 + Math.random() * 1.9
        this.nextFlash = 7 + Math.random() * 9
      }
    }
  }

  applyQuality(preset) {
    if (preset.rainCount !== this.count) this.build(preset)
  }

  dispose() {
    this.scene.remove(this.group)
    this.lines.geometry.dispose()
    this.lines.material.dispose()
  }
}
