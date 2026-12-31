import * as THREE from 'three'
import { buildStation } from './station.js'
import { RainSystem } from './rain.js'
import { SoundScape } from './audio.js'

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
  audio.start()
  engine.updatables.push(station.update.bind(station), rain.update.bind(rain))

  const state = { ...station.state, radioOn: false }
  return {
    state,
    rainRef: rain,
    audioRef: audio,
    setPaused() {},
    perform() {},
    setSettings(next) {
      ref.current = next
      audio.setVolume(next.volume)
      rain.applyQuality(engine.applyQuality(next.quality))
    },
    requestLock() {},
    debugTeleport() {},
    dispose() {
      engine.updatables.length = 0
      rain.dispose()
      audio.dispose()
      station.dispose()
    },
  }
}
