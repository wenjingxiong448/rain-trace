import * as THREE from 'three'
import { buildStation } from './station.js'

// 世界入口：按提交节奏逐步接入场景、雨幕、控制与交互。
export function createWorld(engine, settings, handlers) {
  const ref = { current: settings }
  engine.scene.fog = new THREE.FogExp2(0x0a1416, engine.quality.fogDensity)
  engine.camera.position.set(0.4, 1.62, 1.2)
  engine.camera.rotation.order = 'YXZ'

  const station = buildStation(engine.scene, engine.quality)
  engine.updatables.push(station.update.bind(station))

  const state = { ...station.state, radioOn: false }
  return {
    state,
    setPaused() {},
    perform() {},
    setSettings() {},
    requestLock() {},
    debugTeleport() {},
    dispose() {
      engine.updatables.length = 0
      station.dispose()
    },
  }
}
