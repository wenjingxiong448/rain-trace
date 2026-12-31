import * as THREE from 'three'
import { QUALITY } from './quality.js'

// 2.0 引擎核心：渲染器、相机、主循环与窗口自适应。
export class Engine {
  constructor(canvas, settings) {
    this.canvas = canvas
    this.disposed = false
    this.paused = false
    this.updatables = []
    this.overlayRender = null
    this.renderOverride = null
    this.stats = { frames: 0 }
    this.listeners = {}
    // 统计对象仅在开发态挂到全局，正式构建不暴露
    if (import.meta.env.DEV) window.__v2Stats = this.stats

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08

    // 上下文丢失：阻止默认处理并通知界面，恢复后继续。
    this.onContextLost = event => {
      event.preventDefault()
      this.emit('contextlost')
    }
    this.onContextRestored = () => this.emit('contextrestored')
    canvas.addEventListener('webglcontextlost', this.onContextLost)
    canvas.addEventListener('webglcontextrestored', this.onContextRestored)

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x05090b)
    this.camera = new THREE.PerspectiveCamera(66, 1, 0.05, 80)
    this.camera.position.set(0.4, 1.62, 1.2)

    this.applyQuality(settings.quality)
    this.lastTime = performance.now()
    this.onResize = () => this.resize()
    window.addEventListener('resize', this.onResize)
    this.resize()
    this.tick = this.tick.bind(this)
    requestAnimationFrame(this.tick)
  }

  applyQuality(name) {
    const preset = QUALITY[name] || QUALITY.medium
    this.quality = preset
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatio))
    this.renderer.shadowMap.enabled = preset.shadows
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    if (this.scene.fog) this.scene.fog.density = preset.fogDensity
    return preset
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  setPaused(paused) {
    this.paused = paused
    if (!paused) this.lastTime = performance.now()
  }

  tick() {
    if (this.disposed) return
    requestAnimationFrame(this.tick)
    // 以 performance.now 手动计时（替代已弃用的 THREE.Clock）
    const now = performance.now()
    const rawDt = Math.max(0, (now - this.lastTime) / 1000)
    this.lastTime = now
    const dt = Math.min(rawDt, 0.05)
    if (this.paused) return
    for (const update of this.updatables) update(dt)
    this.stats.frames++
    if (rawDt > 0) this.stats.fps = Math.round((this.stats.fps || 60) * 0.92 + (1 / rawDt) * 0.08)
    const info = this.renderer.info.render
    this.stats.drawCalls = info.calls
    this.stats.triangles = info.triangles
    this.stats.pixelRatio = this.renderer.getPixelRatio()
    this.stats.shadowMapEnabled = this.renderer.shadowMap.enabled
    if (this.renderOverride) this.renderOverride(this.renderer, this.camera)
    else this.renderer.render(this.scene, this.camera)
    if (this.overlayRender) this.overlayRender(this.renderer)
  }

  on(event, fn) {
    (this.listeners[event] ||= []).push(fn)
  }

  emit(event, value) {
    for (const fn of this.listeners[event] || []) fn(value)
  }

  dispose() {
    this.disposed = true
    window.removeEventListener('resize', this.onResize)
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)
    this.scene.traverse(obj => {
      obj.geometry?.dispose?.()
      const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : []
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value && value.isTexture) value.dispose()
        }
        material.dispose()
      }
    })
    this.renderer.dispose()
    if (import.meta.env.DEV && window.__v2Stats === this.stats) delete window.__v2Stats
  }
}
