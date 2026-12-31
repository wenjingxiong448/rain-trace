import * as THREE from 'three'

// 世界入口：按提交节奏逐步接入场景、雨幕、控制与交互。
export function createWorld(engine, settings, handlers) {
  const ref = { current: settings }
  const group = new THREE.Group()
  engine.scene.fog = new THREE.FogExp2(0x0a1416, engine.quality.fogDensity)

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 5),
    new THREE.MeshStandardMaterial({ color: 0x3d3327, roughness: 0.95 }),
  )
  floor.rotation.x = -Math.PI / 2
  group.add(floor)
  group.add(new THREE.AmbientLight(0x2a333a, 0.6))
  engine.scene.add(group)

  const state = {}
  return {
    state,
    setPaused() {},
    perform() {},
    setSettings() {},
    requestLock() {},
    debugTeleport() {},
    dispose() {
      engine.scene.remove(group)
      floor.geometry.dispose()
      floor.material.dispose()
    },
  }
}
