import * as THREE from 'three'

// 准星交互：射线检测视线中心的可交互物件，回调提示标签。
export class InteractionSystem {
  constructor({ camera, getTargets, onPrompt, maxDistance = 2.4 }) {
    this.camera = camera
    this.getTargets = getTargets
    this.onPrompt = onPrompt
    this.ray = new THREE.Raycaster()
    this.ray.far = maxDistance
    this.center = new THREE.Vector2(0, 0)
    this.current = null
    this.promptLabel = null
    this.paused = false
  }

  update() {
    if (this.paused) return
    const targets = this.getTargets()
    this.ray.setFromCamera(this.center, this.camera)
    const hit = this.ray.intersectObjects(targets, false)[0]
    const ref = hit ? hit.object.userData.interactRef : null
    const label = ref ? ref.label : null
    if (label !== this.promptLabel) {
      this.promptLabel = label
      this.current = ref
      this.onPrompt?.(label)
    }
  }

  perform() {
    this.current?.action?.()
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
