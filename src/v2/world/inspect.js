import * as THREE from 'three'

// 检查模式：物件"拿在手里"在独立的叠加场景里渲染，与主场景深度完全隔离——
// 贴柜、贴桌、最大缩放都不会被家具截断。主相机先渲染世界，随后清深度再叠加此场景。
// 灯光位置固定在叠加相机空间内，不随纸面转动跟随，因此背面压痕需要转动角度借光才能看清。
export class InspectSystem {
  constructor({ camera, canvas }) {
    this.camera = camera
    this.canvas = canvas
    this.active = false
    this.object = null
    this.title = ''
    this.dragging = false
    this.tid = null
    this.powered = true

    this.overlayScene = new THREE.Scene()
    this.overlayCamera = new THREE.PerspectiveCamera(camera.fov || 66, 1, 0.01, 10)
    this.overlayScene.add(this.overlayCamera)
    this.ambient = new THREE.AmbientLight(0xfff4e0, 0.5)
    this.overlayScene.add(this.ambient)
    this.keyLight = new THREE.PointLight(0xfff2dd, 1.25, 4, 2)
    this.keyLight.position.set(0.42, 0.38, 0.55)
    this.overlayCamera.add(this.keyLight)
    this.fillLight = new THREE.PointLight(0x8fa7bd, 0.35, 4, 2)
    this.fillLight.position.set(-0.5, 0.1, 0.5)
    this.overlayCamera.add(this.fillLight)

    this.onDown = event => {
      if (!this.active) return
      this.dragging = true
      this.px = event.clientX
      this.py = event.clientY
    }
    this.onMove = event => {
      if (!this.active || !this.dragging) return
      this.rotate(event.clientX - this.px, event.clientY - this.py)
      this.px = event.clientX
      this.py = event.clientY
    }
    this.onUp = () => { this.dragging = false }
    this.onWheel = event => {
      if (!this.active) return
      event.preventDefault()
      this.zoom(event.deltaY)
    }
    this.onTouchStart = event => {
      if (!this.active || !event.touches.length) return
      this.tid = event.touches[0].identifier
      this.px = event.touches[0].clientX
      this.py = event.touches[0].clientY
    }
    this.onTouchMove = event => {
      if (!this.active) return
      const touch = Array.from(event.touches).find(t => t.identifier === this.tid)
      if (!touch) return
      this.rotate(touch.clientX - this.px, touch.clientY - this.py)
      this.px = touch.clientX
      this.py = touch.clientY
      event.preventDefault()
    }
    this.onTouchEnd = () => { this.tid = null }

    canvas.addEventListener('mousedown', this.onDown)
    window.addEventListener('mousemove', this.onMove)
    window.addEventListener('mouseup', this.onUp)
    canvas.addEventListener('wheel', this.onWheel, { passive: false })
    canvas.addEventListener('touchstart', this.onTouchStart, { passive: true })
    canvas.addEventListener('touchmove', this.onTouchMove, { passive: false })
    canvas.addEventListener('touchend', this.onTouchEnd)
    canvas.addEventListener('touchcancel', this.onTouchEnd)
  }

  // 台灯熄灭时检查画面也变暗（压痕不可见）
  setPowered(on) {
    this.powered = on
    this.applyLighting()
  }

  applyLighting() {
    this.keyLight.intensity = this.powered ? 1.25 : 0.05
    this.fillLight.intensity = this.powered ? 0.35 : 0.1
    this.ambient.intensity = this.powered ? 0.5 : 0.16
  }

  start(mesh, { title = '' } = {}) {
    this.exit()
    mesh.updateWorldMatrix(true, false)
    this.saved = {
      parent: mesh.parent,
      position: mesh.position.clone(),
      quaternion: mesh.quaternion.clone(),
      scale: mesh.scale.clone(),
    }
    this.overlayCamera.add(mesh)
    mesh.position.set(0, -0.03, -0.5)
    // 默认把纸面转向镜头（YXZ 序：横向拖拽绕屏幕竖轴翻面，纵向拖拽前后倾）
    mesh.rotation.order = 'YXZ'
    mesh.rotation.set(Math.PI / 2, 0, 0)
    // 按包围盒把物件规整到手中合适的大小
    const size = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).length()
    if (size > 1e-6) mesh.scale.multiplyScalar(0.46 / size)
    this.object = mesh
    this.title = title
    this.active = true
    this.dragging = false
    this.tid = null
    this.applyLighting()
  }

  rotate(dx, dy) {
    if (!this.object) return
    this.object.rotation.y += dx * 0.006
    this.object.rotation.x = Math.max(-2.2, Math.min(2.2, this.object.rotation.x + dy * 0.005))
  }

  zoom(delta) {
    if (!this.object) return
    this.object.position.z = Math.max(-0.82, Math.min(-0.28, this.object.position.z + delta * 0.0006))
  }

  exit() {
    if (this.object) {
      const mesh = this.object
      this.saved.parent.add(mesh)
      mesh.position.copy(this.saved.position)
      mesh.quaternion.copy(this.saved.quaternion)
      mesh.scale.copy(this.saved.scale)
      this.object = null
    }
    this.active = false
    this.dragging = false
    this.tid = null
  }

  // 由引擎在主场景渲染之后调用：清深度后单独渲染叠加场景（保留主场景画面）
  render(renderer) {
    if (!this.active) return
    if (this.overlayCamera.aspect !== this.camera.aspect || this.overlayCamera.fov !== this.camera.fov) {
      this.overlayCamera.aspect = this.camera.aspect
      this.overlayCamera.fov = this.camera.fov
      this.overlayCamera.updateProjectionMatrix()
    }
    const prevAutoClear = renderer.autoClear
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(this.overlayScene, this.overlayCamera)
    renderer.autoClear = prevAutoClear
  }

  dispose() {
    this.exit()
    this.canvas.removeEventListener('mousedown', this.onDown)
    window.removeEventListener('mousemove', this.onMove)
    window.removeEventListener('mouseup', this.onUp)
    this.canvas.removeEventListener('wheel', this.onWheel)
    this.canvas.removeEventListener('touchstart', this.onTouchStart)
    this.canvas.removeEventListener('touchmove', this.onTouchMove)
    this.canvas.removeEventListener('touchend', this.onTouchEnd)
    this.canvas.removeEventListener('touchcancel', this.onTouchEnd)
  }
}
