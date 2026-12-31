import * as THREE from 'three'
import { buildStation } from './station.js'
import { RainSystem } from './rain.js'
import { SoundScape } from './audio.js'
import { FirstPersonControls } from './controls.js'

// 世界入口：按提交节奏逐步接入场景、雨幕、控制与交互。
export function createWorld(engine, settings, handlers) {
  const ref = { current: settings }
  engine.scene.fog = new THREE.FogExp2(0x0a1416, engine.quality.fogDensity)
  engine.camera.position.set(0.4, 1.62, 1.2)
  engine.camera.rotation.order = 'YXZ'

  const station = buildStation(engine.scene, engine.quality)
  const audio = new SoundScape(settings.volume)
  const rain = new RainSystem(engine.scene, engine.quality, {
    lightning: station.lights.lightning,
    onThunder: () => audio.thunder(),
  })
  const controls = new FirstPersonControls({
    canvas: engine.canvas,
    camera: engine.camera,
    colliders: station.colliders,
    getSensitivity: () => ref.current.sensitivity,
    onUnlock: handlers.onUnlock,
  })
  audio.start()
  engine.updatables.push(
    station.update.bind(station),
    rain.update.bind(rain),
    controls.update.bind(controls),
  )

  const state = { ...station.state, radioOn: false }
  return {
    state,
    rainRef: rain,
    audioRef: audio,
    setPaused(paused) {
      controls.setPaused(paused)
    },
    perform() {},
    setSettings(next) {
      ref.current = next
      audio.setVolume(next.volume)
      rain.applyQuality(engine.applyQuality(next.quality))
    },
    requestLock() {
      controls.requestLock()
    },
    debugTeleport(x, z, yaw = 0) {
      engine.camera.position.set(x, 1.62, z)
      controls.yaw = yaw
      controls.pitch = 0
      engine.camera.rotation.set(0, yaw, 0)
    },
    getPos() {
      return { x: engine.camera.position.x, z: engine.camera.position.z }
    },
    dispose() {
      engine.updatables.length = 0
      controls.dispose()
      rain.dispose()
      audio.dispose()
      station.dispose()
    },
  }
}
