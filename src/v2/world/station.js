import * as THREE from 'three'
import { makeBox } from '../engine/collision.js'
import {
  wallTexture, skirtTexture, woodTexture, floorTexture, metalTexture,
  calendarTexture, clockTexture, chartTexture, documentTexture,
} from './textures.js'

// 旧气象站办公室：程序化几何 + 怀旧配色（方案 §7）。
// 内部空间：x ∈ [-3.5, 3.5]，z ∈ [-1.7, 1.7]，层高 3.1；窗在前墙。
export function buildStation(scene, quality) {
  const group = new THREE.Group()
  scene.add(group)
  const disposables = []
  const colliders = []
  const pickables = []
  const occluders = []
  const tweens = []
  const state = { lampOn: true, drawerOpen: false, radioOn: false }

  const track = item => { disposables.push(item); return item }
  const mat = (color, options = {}) =>
    track(new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...options }))
  const basicMat = (color, options = {}) =>
    track(new THREE.MeshBasicMaterial({ color, ...options }))

  function box(w, h, d, material, x, y, z, { cast = true, receive = true } = {}) {
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), material)
    mesh.position.set(x, y, z)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    group.add(mesh)
    return mesh
  }

  function plane(w, h, material, x, y, z, rotation = null) {
    const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), material)
    mesh.position.set(x, y, z)
    if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2])
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }

  function cylinder(rTop, rBottom, h, material, x, y, z, rotation = null, segments = 20) {
    const mesh = new THREE.Mesh(track(new THREE.CylinderGeometry(rTop, rBottom, h, segments)), material)
    mesh.position.set(x, y, z)
    if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2])
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }

  // ---------- 围护结构 ----------
  const wallMat = mat(0xb0a486, { roughness: 0.96, map: wallTexture() })
  const skirtMat = mat(0x2e4a41, { roughness: 0.92, map: skirtTexture() })
  const woodMat = mat(0x5c4630, { roughness: 0.85, map: floorTexture() })
  const darkWood = mat(0x4a3a28, { roughness: 0.8 })
  const deskWoodMat = mat(0x6a5233, { roughness: 0.7, map: woodTexture() })
  const paperMat = mat(0xe8dfc4, { roughness: 0.9 })
  const brassMat = mat(0xb99a5a, { roughness: 0.35, metalness: 0.6 })

  // 地面与顶
  box(7.5, 0.1, 3.55, woodMat, 0, -0.05, 0, { cast: false })
  box(7.5, 0.15, 3.55, mat(0x3a3f38, { roughness: 1 }), 0, 3.175, 0, { cast: false })

  // 前墙（含窗洞：x ∈ [-0.45, 1.25]，y ∈ [0.95, 2.35]）
  const frontLeftWall = box(3.2, 3.25, 0.15, wallMat, -2.05, 1.625, -1.775, { cast: false })
  const frontRightWall = box(2.4, 3.25, 0.15, wallMat, 2.45, 1.625, -1.775, { cast: false })
  const frontTopWall = box(1.7, 0.9, 0.15, wallMat, 0.4, 2.8, -1.775, { cast: false })
  const frontSillWall = box(1.7, 0.95, 0.15, wallMat, 0.4, 0.475, -1.775, { cast: false })
  // 后墙、左右墙
  const backWall = box(7.5, 3.25, 0.15, wallMat, 0, 1.625, 1.775, { cast: false })
  const leftWall = box(0.15, 3.25, 3.55, wallMat, -3.575, 1.625, 0, { cast: false })
  const rightWall = box(0.15, 3.25, 3.55, wallMat, 3.575, 1.625, 0, { cast: false })
  // 绿色墙裙（贴内墙一圈）
  box(7.28, 1.15, 0.03, skirtMat, 0, 0.575, -1.68, { cast: false })
  box(7.28, 1.15, 0.03, skirtMat, 0, 0.575, 1.68, { cast: false })
  box(0.03, 1.15, 3.3, skirtMat, -3.48, 0.575, 0, { cast: false })
  box(0.03, 1.15, 3.3, skirtMat, 3.48, 0.575, 0, { cast: false })

  // 窗框与玻璃
  box(0.08, 1.5, 0.08, darkWood, -0.47, 1.65, -1.73)
  box(0.08, 1.5, 0.08, darkWood, 1.27, 1.65, -1.73)
  box(1.82, 0.08, 0.08, darkWood, 0.4, 0.93, -1.73)
  box(1.82, 0.08, 0.08, darkWood, 0.4, 2.37, -1.73)
  box(1.7, 0.05, 0.05, darkWood, 0.4, 1.65, -1.73)
  const glass = plane(1.7, 1.4, mat(0x7d98a8, { transparent: true, opacity: 0.14, roughness: 0.15, metalness: 0.1 }), 0.4, 1.65, -1.78)

  // 房间外围碰撞：四面墙（含窗洞整段）、关闭的门。
  colliders.push(
    makeBox(0, -1.755, 3.8, 0.12),   // 前墙（覆盖窗户）
    makeBox(0.4, -1.755, 0.85, 0.12), // 窗洞位置再加固一层
    makeBox(0, 1.755, 3.8, 0.12),    // 后墙
    makeBox(-3.575, 0, 0.12, 1.9),   // 左墙
    makeBox(3.575, 0, 0.12, 1.9),    // 右墙
    makeBox(3.5, 0.9, 0.14, 0.55),   // 关闭状态的门
  )
  // 交互射线遮挡物：墙体、玻璃与门，防止隔空操作。
  occluders.push(frontLeftWall, frontRightWall, frontTopWall, frontSillWall, backWall, leftWall, rightWall, glass)

  // ---------- 窗外夜色 ----------
  plane(18, 10, basicMat(0x05090d), 0.4, 4, -8.5)
  const buildings = [
    [-4.6, 2.6, 1.1], [-2.4, 3.4, 1.7], [0.2, 2.2, 2.4], [2.6, 3.0, 1.5], [5.0, 2.4, 0.9],
  ]
  for (const [bx, bw, bh] of buildings) {
    box(bw, bh, 0.6, mat(0x121a20, { roughness: 1 }), bx, bh / 2, -7.4, { cast: false, receive: false })
  }
  const dotMat = basicMat(0xd8a45c)
  for (const [dx, dy] of [[-4.8, 1.6], [-4.3, 0.9], [-2.6, 2.4], [-2.2, 1.2], [0.4, 1.8], [2.8, 2.1], [2.4, 0.8], [5.1, 1.4]]) {
    plane(0.09, 0.11, dotMat, dx, dy, -7.05)
  }
  cylinder(0.035, 0.045, 3.0, mat(0x20242a, { roughness: 0.7 }), -1.9, 1.5, -4.9)
  box(0.34, 0.1, 0.16, mat(0x20242a, { roughness: 0.7 }), -1.9, 3.02, -4.9)
  const streetGlow = new THREE.PointLight(0xd8b46a, 22, 12, 1.8)
  streetGlow.position.set(-1.9, 2.95, -4.8)
  group.add(streetGlow)

  // ---------- 灯光 ----------
  group.add(new THREE.HemisphereLight(0x27343a, 0x141a16, 0.65))
  const moon = new THREE.DirectionalLight(0x9fb8cf, 0.75)
  moon.position.set(0.4, 5, -6)
  moon.target.position.set(0.4, 1, 0.5)
  group.add(moon, moon.target)
  const lightning = new THREE.DirectionalLight(0xcfe0ee, 0)
  lightning.position.set(2.5, 7, -7)
  group.add(lightning)

  const lampLight = new THREE.PointLight(0xffc98a, 6, 7, 1.7)
  lampLight.position.set(1.02, 1.2, -1.3)
  lampLight.castShadow = quality.shadows
  if (quality.shadows) {
    lampLight.shadow.mapSize.set(quality.shadowMap, quality.shadowMap)
    lampLight.shadow.bias = -0.004
    lampLight.shadow.camera.near = 0.1
    lampLight.shadow.camera.far = 7
  }
  group.add(lampLight)

  // ---------- 办公桌 ----------
  const deskTop = box(1.6, 0.06, 0.8, deskWoodMat, 1.7, 0.78, -1.15)
  for (const [lx, lz] of [[0.98, -1.49], [2.42, -1.49], [0.98, -0.81], [2.42, -0.81]]) {
    box(0.06, 0.75, 0.06, darkWood, lx, 0.375, lz)
  }
  plane(1.44, 0.66, mat(0x9fb6b8, { transparent: true, opacity: 0.22, roughness: 0.1, metalness: 0.2 }), 1.7, 0.818, -1.14, [-Math.PI / 2, 0, 0])
  for (const [px, pz, rot] of [[2.05, -1.05, 0.12], [1.35, -1.3, -0.08], [1.85, -0.95, 0.3]]) {
    const p = box(0.21, 0.006, 0.29, paperMat, px, 0.836, pz)
    p.rotation.y = rot
  }
  colliders.push(makeBox(1.7, -1.15, 0.82, 0.42))

  // 台灯（灯罩不投影，避免把点光源包成一片黑影）
  const bulbMat = mat(0xffe2b0, { emissive: 0xffd9a0, emissiveIntensity: 1.6 })
  const shadeMat = mat(0x2e4038, { roughness: 0.55, side: THREE.DoubleSide, emissive: 0xffc98a, emissiveIntensity: 0.35 })
  cylinder(0.075, 0.09, 0.03, mat(0x2e4038, { roughness: 0.5 }), 1.02, 0.825, -1.32)
  cylinder(0.016, 0.016, 0.36, mat(0x2e4038, { roughness: 0.5 }), 1.02, 1.0, -1.32, [0, 0, 0.22])
  const shade = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.16, 0.17, 18, 1, true)), shadeMat)
  shade.position.set(1.06, 1.19, -1.31)
  group.add(shade)
  const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.035, 12, 10)), bulbMat)
  bulb.position.set(1.06, 1.16, -1.31)
  group.add(bulb)

  // 电话
  const phoneGroup = new THREE.Group()
  const phoneBase = box(0.26, 0.09, 0.2, mat(0x22201c, { roughness: 0.55 }), 2.2, 0.865, -1.28)
  const handset = box(0.24, 0.05, 0.07, mat(0x191815, { roughness: 0.5 }), 2.2, 0.935, -1.28)
  phoneGroup.add(phoneBase, handset)
  group.add(phoneGroup)

  // 年报（可拿起查看）：正面为可读排版的公文
  const reportFront = documentTexture({
    title: '北坡气象观测站 · 年报摘录',
    lines: ['日期：2003年8月17日', '天气：晴', '降水量：0.0 毫米', '观测员：林岑', '复核：沈唯'],
    stamp: { x: 128, y: 292 },
  })
  const reportSideMat = mat(0xcabf9e, { roughness: 0.95 })
  const report = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.24, 0.012, 0.32)),
    [
      reportSideMat, reportSideMat,
      mat(0xe6dcc0, { roughness: 0.92, map: reportFront }),
      mat(0xd8cdb0, { roughness: 0.95 }),
      reportSideMat, reportSideMat,
    ],
  )
  report.position.set(1.62, 0.842, -1.02)
  report.rotation.y = 0.16
  report.castShadow = true
  report.receiveShadow = true
  group.add(report)

  // 椅子
  box(0.44, 0.06, 0.42, darkWood, 1.6, 0.46, -0.45)
  for (const [lx, lz] of [[1.42, -0.62], [1.78, -0.62], [1.42, -0.28], [1.78, -0.28]]) {
    box(0.05, 0.44, 0.05, darkWood, lx, 0.22, lz)
  }
  const chairBack = box(0.42, 0.5, 0.045, darkWood, 1.6, 0.73, -0.26)
  chairBack.rotation.x = 0.08
  colliders.push(makeBox(1.6, -0.45, 0.26, 0.26))

  // ---------- 档案柜 ----------
  const cabinetMat = mat(0x3c4a44, { roughness: 0.5, metalness: 0.45, map: metalTexture() })
  box(0.55, 1.34, 0.6, cabinetMat, -2.7, 0.67, -1.3)
  const drawerGroup = new THREE.Group()
  const drawerFront = box(0.47, 0.28, 0.03, cabinetMat, -2.7, 1.11, -0.985)
  const drawerHandle = box(0.16, 0.03, 0.02, brassMat, -2.7, 1.11, -0.96)
  const drawerTray = box(0.44, 0.2, 0.4, mat(0x2c3833, { roughness: 0.7 }), -2.7, 1.06, -1.22)
  drawerGroup.add(drawerFront, drawerHandle, drawerTray)
  group.add(drawerGroup)
  box(0.47, 0.28, 0.03, cabinetMat, -2.7, 0.78, -0.985)
  box(0.16, 0.03, 0.02, brassMat, -2.7, 0.78, -0.96)
  colliders.push(makeBox(-2.7, -1.3, 0.3, 0.33))
  // 柜顶杂物
  cylinder(0.045, 0.05, 0.1, mat(0xd8d3c2, { roughness: 0.4 }), -2.58, 1.39, -1.18)
  box(0.3, 0.06, 0.22, mat(0x6e5a3e, { roughness: 0.9 }), -2.82, 1.37, -1.38)

  // ---------- 边桌与收音机 ----------
  box(0.5, 0.04, 0.5, darkWood, -1.2, 0.62, -1.35)
  for (const [lx, lz] of [[-1.4, -1.55], [-1.0, -1.55], [-1.4, -1.15], [-1.0, -1.15]]) {
    box(0.045, 0.6, 0.045, darkWood, lx, 0.31, lz)
  }
  colliders.push(makeBox(-1.2, -1.35, 0.27, 0.27))
  const radioBody = box(0.44, 0.26, 0.16, mat(0x5a4632, { roughness: 0.7 }), -1.2, 0.77, -1.33)
  const dialMat = mat(0x2a2a26, { emissive: 0xd8b46a, emissiveIntensity: 0 })
  const dial = cylinder(0.055, 0.055, 0.02, dialMat, -1.2, 0.82, -1.245, [Math.PI / 2, 0, 0])
  box(0.15, 0.1, 0.012, mat(0x241d15, { roughness: 0.6 }), -1.34, 0.78, -1.248)
  cylinder(0.02, 0.02, 0.02, brassMat, -1.07, 0.8, -1.246, [Math.PI / 2, 0, 0])
  cylinder(0.02, 0.02, 0.02, brassMat, -1.07, 0.73, -1.246, [Math.PI / 2, 0, 0])
  const radioGroup = new THREE.Group()
  radioGroup.add(radioBody, dial)
  group.add(radioGroup)

  // ---------- 墙面细节 ----------
  plane(1.5, 0.95, mat(0x4a3826, { roughness: 1 }), -3.485, 1.75, 0.1, [0, Math.PI / 2, 0])
  // 观测图（可读排版）
  plane(0.42, 0.32, mat(0xeee6cc, { roughness: 0.95, map: chartTexture() }), -3.478, 1.86, -0.15, [0, Math.PI / 2, 0])
  plane(0.2, 0.27, paperMat, -3.478, 1.6, 0.28, [0, Math.PI / 2, 0])
  // 挂历（1998 年 8 月）
  plane(0.36, 0.54, mat(0xf0e8d2, { roughness: 0.95, map: calendarTexture() }), 3.478, 1.66, -0.3, [0, -Math.PI / 2, 0])
  // 墙上时钟（显示真实时间，秒针持续走动）
  const clockGroup = new THREE.Group()
  clockGroup.position.set(-1.5, 2.28, 1.66)
  const clockRim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24)), mat(0x2a2620, { roughness: 0.5, metalness: 0.2 }))
  clockRim.rotation.x = Math.PI / 2
  clockGroup.add(clockRim)
  const clockFace = new THREE.Mesh(track(new THREE.CircleGeometry(0.15, 24)), mat(0xe8e2cc, { roughness: 0.85, map: clockTexture() }))
  clockFace.position.z = -0.028
  clockFace.rotation.y = Math.PI
  clockGroup.add(clockFace)
  const handMat = mat(0x2a2620, { roughness: 0.6 })
  const secondMat = mat(0x8e2f2a, { roughness: 0.6 })
  function makeHand(length, width, material, z) {
    const geo = track(new THREE.BoxGeometry(width, length, 0.006))
    geo.translate(0, length / 2 - 0.02, 0)
    const hand = new THREE.Mesh(geo, material)
    hand.position.z = z
    clockGroup.add(hand)
    return hand
  }
  const hourHand = makeHand(0.085, 0.018, handMat, -0.034)
  const minuteHand = makeHand(0.125, 0.012, handMat, -0.03)
  const secondHand = makeHand(0.135, 0.006, secondMat, -0.026)
  group.add(clockGroup)

  // 门与门后红伞
  const door = box(0.05, 2.05, 0.92, darkWood, 3.45, 1.025, 0.9)
  occluders.push(door)
  const knob = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 12, 10)), brassMat)
  knob.position.set(3.41, 1.05, 0.52)
  group.add(knob)
  const umbrellaGroup = new THREE.Group()
  const shaft = cylinder(0.016, 0.016, 1.06, mat(0x2c2620, { roughness: 0.6 }), 0, 0.53, 0)
  const canopy = new THREE.Mesh(track(new THREE.ConeGeometry(0.4, 0.3, 16)), mat(0x8e2f2a, { roughness: 0.5 }))
  canopy.position.set(0, 1.16, 0)
  canopy.castShadow = true
  umbrellaGroup.add(shaft, canopy)
  umbrellaGroup.position.set(3.22, 0, 1.38)
  umbrellaGroup.rotation.z = -0.14
  group.add(umbrellaGroup)
  colliders.push(makeBox(3.2, 1.4, 0.16, 0.18))

  // 地毯与顶灯（熄灭）
  box(2.4, 0.012, 1.5, mat(0x5e2f2c, { roughness: 1 }), 0.2, 0.006, 0.3, { cast: false })
  cylinder(0.01, 0.01, 0.25, mat(0x20242a), 0, 2.98, 0.2, null, 8)
  const ceilingShade = new THREE.Mesh(track(new THREE.ConeGeometry(0.22, 0.18, 16)), mat(0x2a2a26, { roughness: 0.7 }))
  ceilingShade.position.set(0, 2.86, 0.2)
  ceilingShade.castShadow = true
  group.add(ceilingShade)

  // ---------- 交互登记 ----------
  const interactMeshes = {
    lamp: [shade, bulb],
    phone: [phoneBase, handset],
    report: [report],
    drawer: [drawerFront, drawerHandle],
    radio: [radioBody, dial],
  }
  for (const [id, meshes] of Object.entries(interactMeshes)) {
    for (const mesh of meshes) {
      mesh.userData.interactId = id
      pickables.push(mesh)
    }
  }

  // ---------- 动画与接口 ----------
  function tween(dur, fn, onDone) {
    tweens.push({ t: 0, dur, fn, onDone })
  }

  function stepTweens(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const item = tweens[i]
      item.t += dt
      const k = Math.min(item.t / item.dur, 1)
      item.fn(k * k * (3 - 2 * k))
      if (k >= 1) {
        tweens.splice(i, 1)
        item.onDone?.()
      }
    }
  }

  function stepClock() {
    const now = new Date()
    const s = now.getSeconds() + now.getMilliseconds() / 1000
    const m = now.getMinutes() + s / 60
    const h = now.getHours() % 12 + m / 60
    secondHand.rotation.z = -(s / 60) * Math.PI * 2
    minuteHand.rotation.z = -(m / 60) * Math.PI * 2
    hourHand.rotation.z = -(h / 12) * Math.PI * 2
  }

  return {
    group,
    colliders,
    occluders,
    pickables,
    state,
    lights: { lampLight, bulbMat, dialMat, moon, lightning, streetGlow },
    setLamp(on) {
      state.lampOn = on
      lampLight.intensity = on ? 6 : 0
      bulbMat.emissiveIntensity = on ? 1.6 : 0.06
      shadeMat.emissiveIntensity = on ? 0.35 : 0.03
    },
    setDrawer(open) {
      state.drawerOpen = open
      const from = drawerGroup.position.z
      const to = open ? 0.32 : 0
      tween(0.4, k => { drawerGroup.position.z = from + (to - from) * k })
    },
    setRadioDial(on) {
      dialMat.emissiveIntensity = on ? 1.1 : 0
    },
    update(dt) {
      stepTweens(dt)
      stepClock()
    },
    dispose() {
      scene.remove(group)
      for (const item of disposables) item.dispose?.()
    },
  }
}
