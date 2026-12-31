import * as THREE from 'three'

// 准星交互：射线检测视线中心的可交互物件；实体遮挡物优先，防止隔空操作。
// getForcedPrompt 允许某些状态（如听筒已举到耳边）绕过射线直接给出提示。
export class InteractionSystem {
  constructor({ camera, getTargets, getOccluders, getForcedPrompt, onPrompt, maxDistance = 2.4 }) {
    this.camera = camera
    this.getTargets = getTargets
    this.getOccluders = getOccluders || (() => [])
    this.getForcedPrompt = getForcedPrompt || null
    this.onPrompt = onPrompt
    this.ray = new THREE.Raycaster()
    this.ray.far = maxDistance
    this.occlusionRay = new THREE.Raycaster()
    this.center = new THREE.Vector2(0, 0)
    this.current = null
    this.promptLabel = null
    this.paused = false
  }

  update() {
    if (this.paused) return
    const forced = this.getForcedPrompt?.() || null
    let ref = forced
    if (!ref) {
      const targets = this.getTargets()
      this.ray.setFromCamera(this.center, this.camera)
      const hit = this.ray.intersectObjects(targets, false)[0]
      if (hit) {
        // 遮挡检测：任何实体（墙、玻璃、门、柜体）比目标更近时，目标不可交互。
        this.occlusionRay.setFromCamera(this.center, this.camera)
        this.occlusionRay.far = hit.distance - 0.02
        const blocker = this.occlusionRay.intersectObjects(this.getOccluders(), false)[0]
        if (!blocker) ref = hit.object.userData.interactRef
      }
    }
    // 可用性校验：如抽屉未完全打开时的便签不可提示
    if (ref && typeof ref.available === 'function' && !ref.available()) ref = null
    const label = ref ? ref.label : null
    if (label !== this.promptLabel) {
      this.promptLabel = label
      this.current = ref
      this.onPrompt?.(label)
    }
  }

  // 执行时再次校验可用性，避免提示过期或状态在帧间变化后误触发。
  perform() {
    const ref = this.current
    if (!ref) return
    if (typeof ref.available === 'function' && !ref.available()) {
      this.current = null
      this.promptLabel = null
      this.onPrompt?.(null)
      return
    }
    ref.action?.()
  }

  setPaused(paused) {
    this.paused = paused
    if (paused && this.promptLabel) {
      this.promptLabel = null
      this.current = null
      this.onPrompt?.(null)
    }
  }
}
