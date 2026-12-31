import * as THREE from 'three'

// 检查模式：把物件"拿在手里"——挂在相机前方，可拖拽旋转、滚轮缩放、翻面细看。
// 附带一盏跟随相机的侧光，背面压痕等细节需要转动角度借光才能看清。
export class InspectSystem {
  constructor({ camera, canvas }) {
    this.camera = camera
    this.canvas = canvas
    this.active = false
    this.object = null
    this.title = ''
    this.light = new THREE.PointLight(0xfff2dd, 1.2, 3, 2)
    this.light.position.set(0.3, 0.34, 0.42)
    this.dragging = false
    this.tid = null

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

  start(mesh, { title = '' } = {}) {
    this.exit()
    mesh.updateWorldMatrix(true, false)
    this.saved = {
      parent: mesh.parent,
      position: mesh.position.clone(),
      quaternion: mesh.quaternion.clone(),
      scale: mesh.scale.clone(),
    }
    this.camera.add(mesh)
    mesh.position.set(0, -0.03, -0.5)
    // 默认把纸面转向镜头（YXZ 序：横向拖拽绕屏幕竖轴翻面，纵向拖拽前后倾）
    mesh.rotation.order = 'YXZ'
    mesh.rotation.set(Math.PI / 2, 0, 0)
    // 按包围盒把物件规整到手中合适的大小
    const size = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).length()
    if (size > 1e-6) mesh.scale.multiplyScalar(0.46 / size)
    this.camera.add(this.light)
    this.object = mesh
    this.title = title
    this.active = true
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
      this.camera.remove(this.light)
      this.saved.parent.add(mesh)
      mesh.position.copy(this.saved.position)
      mesh.quaternion.copy(this.saved.quaternion)
      mesh.scale.copy(this.saved.scale)
      this.object = null
    }
    this.active = false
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
