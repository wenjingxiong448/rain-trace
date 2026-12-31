import * as THREE from 'three'
import {
  reportFrontTexture2, reportBackTexture2, photoTexture, cassetteTexture, boardTexture, markTexture,
} from './textures.js'

// 序章新增三维道具：门边值班台与低压分配板、排风、柜灯、复听标记、旧磁带、试播器、照片与新版年报组件。
// 返回各道具句柄供序章控制器驱动；几何/材质统一登记，随世界销毁。
export function buildPrologueProps({ scene, station, camera, quality }) {
  const disposables = []
  const group = new THREE.Group()
  scene.add(group)
  const track = item => { disposables.push(item); return item }
  const mat = (color, options = {}) => track(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options }))
  const box = (w, h, d, material, x, y, z, cast = true) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), material)
    m.position.set(x, y, z)
    m.castShadow = cast
    m.receiveShadow = true
    group.add(m)
    return m
  }
  const plane = (w, h, material, x, y, z, rot = null) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), material)
    m.position.set(x, y, z)
    if (rot) m.rotation.set(rot[0], rot[1], rot[2])
    m.receiveShadow = true
    group.add(m)
    return m
  }
  const cylinder = (rt, rb, h, material, x, y, z, rot = null, seg = 14) => {
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(rt, rb, h, seg)), material)
    m.position.set(x, y, z)
    if (rot) m.rotation.set(rot[0], rot[1], rot[2])
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
    return m
  }

  // ---------- 门边值班台与低压设备分配板 ----------
  const darkWood = mat(0x4a3a28, { roughness: 0.8 })
  box(0.5, 0.04, 0.62, darkWood, 3.1, 0.78, 0.05)
  for (const [lx, lz] of [[2.88, 0.3], [3.32, 0.3], [2.88, -0.2], [3.32, -0.2]]) {
    box(0.045, 0.76, 0.045, darkWood, lx, 0.38, lz)
  }
  box(0.44, 0.3, 0.04, mat(0x5a4632, { roughness: 0.9 }), 3.1, 0.95, -0.2)
  station.colliders.push({ minX: 2.84, maxX: 3.36, minZ: -0.27, maxZ: 0.37, y0: 0, y1: 3 })
  const boardMat = mat(0x3a4640, { roughness: 0.55, metalness: 0.35, map: boardTexture(), emissive: 0xffffff, emissiveMap: boardTexture(), emissiveIntensity: 0.16 })
  const board = plane(0.36, 0.42, boardMat, 3.478, 1.42, 0.05, [0, -Math.PI / 2, 0])
  const boardLedMat = mat(0x3a1c18, { emissive: 0xd8b46a, emissiveIntensity: 0 })
  const boardLed = cylinder(0.012, 0.012, 0.014, boardLedMat, 3.468, 1.6, -0.02, [0, 0, Math.PI / 2], 10)

  // ---------- 排风风扇（左墙高处） ----------
  const fanGroup = new THREE.Group()
  fanGroup.position.set(-3.46, 2.5, 0.9)
  fanGroup.rotation.y = Math.PI / 2
  const fanRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.19, 0.022, 8, 24)), mat(0x2c3438, { roughness: 0.5, metalness: 0.4 }))
  fanGroup.add(fanRing)
  const fanBack = new THREE.Mesh(track(new THREE.CircleGeometry(0.18, 20)), mat(0x14181a, { roughness: 0.9 }))
  fanBack.position.z = -0.01
  fanGroup.add(fanBack)
  const fanBlades = new THREE.Group()
  const bladeMat = mat(0x4a565a, { roughness: 0.5, metalness: 0.3 })
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.05, 0.006)), bladeMat)
    blade.position.x = 0.07
    blade.rotation.z = 0.35
    const holder = new THREE.Group()
    holder.rotation.z = (i / 4) * Math.PI * 2
    holder.add(blade)
    fanBlades.add(holder)
  }
  fanGroup.add(fanBlades)
  group.add(fanGroup)

  // ---------- 柜灯（柜顶上方鹅颈灯，照亮柜门与复听标记） ----------
  const lampShadeMat = mat(0x2e4038, { roughness: 0.5, emissive: 0xffc98a, emissiveIntensity: 0.02, side: THREE.DoubleSide })
  cylinder(0.012, 0.012, 0.34, mat(0x2a2e2c, { roughness: 0.5 }), -2.88, 1.48, -1.42, [0.25, 0, 0.35], 8)
  const cabShade = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.11, 0.11, 14, 1, true)), lampShadeMat)
  cabShade.position.set(-2.68, 1.62, -1.2)
  cabShade.rotation.x = 0.5
  group.add(cabShade)
  const cabBulbMat = mat(0xffe2b0, { emissive: 0xffd9a0, emissiveIntensity: 0.04 })
  const cabBulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.026, 10, 8)), cabBulbMat)
  cabBulb.position.set(-2.68, 1.59, -1.19)
  group.add(cabBulb)
  const cabinetLamp = new THREE.PointLight(0xffe0b4, 0, 5.5, 1.8)
  cabinetLamp.position.set(-2.66, 1.56, -1.12)
  group.add(cabinetLamp)
  // 复听标记（柜体正面右侧：手绘刻度与红缺口）
  const markMat = mat(0xffffff, { map: markTexture(), transparent: true, emissive: 0xffffff, emissiveMap: markTexture(), emissiveIntensity: 0.06, roughness: 0.8, depthWrite: false })
  const mark = plane(0.075, 0.11, markMat, -2.5, 1.0, -0.985)

  // ---------- 旧磁带（在抽屉内，随抽屉移动） ----------
  const cassetteMat = mat(0x23211f, { roughness: 0.6 })
  const cassette = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.018, 0.065)), [
    cassetteMat, cassetteMat,
    mat(0xe6dcc2, { roughness: 0.85, map: cassetteTexture() }),
    cassetteMat, cassetteMat, cassetteMat,
  ])
  cassette.position.set(-2.56, 0.976, -1.22)
  cassette.rotation.y = -0.25
  cassette.castShadow = true
  station.objects.drawerGroup.add(cassette)

  // ---------- 试播器（桌面后缘靠窗，卷轴转动） ----------
  const deckMat = mat(0x3c4148, { roughness: 0.5, metalness: 0.35 })
  box(0.24, 0.07, 0.16, deckMat, 1.95, 0.846, -1.42)
  const deckFace = plane(0.2, 0.1, mat(0x22262a, { roughness: 0.6 }), 1.95, 0.886, -1.42, [-Math.PI / 2, 0, 0])
  deckFace.castShadow = false
  const reelMat = mat(0x9aa2a8, { roughness: 0.4, metalness: 0.5 })
  const reels = []
  for (const rx of [1.895, 2.005]) {
    const reel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.028, 0.008, 14)), reelMat)
    reel.position.set(rx, 0.888, -1.44)
    group.add(reel)
    reels.push(reel)
  }
  const deckLedMat = mat(0x3a1c18, { emissive: 0xff5544, emissiveIntensity: 0 })
  cylinder(0.008, 0.008, 0.008, deckLedMat, 2.045, 0.889, -1.385, [0, 0, 0], 8)
  // 试播器到收音机的有线测试输入
  const deckCable = new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.83, 0.87, -1.46),
    new THREE.Vector3(1.3, 0.815, -1.53),
    new THREE.Vector3(0.3, 0.8, -1.56),
    new THREE.Vector3(-0.8, 0.8, -1.5),
    new THREE.Vector3(-1.08, 0.8, -1.38),
  ]), 40, 0.006, 6)), mat(0x1c1a16, { roughness: 0.7 }))
  group.add(deckCable)

  // ---------- 照片（取出后放在桌面，初始隐藏） ----------
  const photoSide = mat(0xd8cdb0, { roughness: 0.9 })
  const photo = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.002, 0.2)), [
    photoSide, photoSide,
    mat(0xe9e2cf, { roughness: 0.85, map: photoTexture() }),
    photoSide, photoSide, photoSide,
  ])
  photo.position.set(1.98, 0.846, -1.02)
  photo.rotation.y = -0.22
  photo.visible = false
  photo.castShadow = true
  group.add(photo)

  // ---------- 新版年报组件（封皮、叠页、装订线、折角、夹层照片） ----------
  const assembly = new THREE.Group()
  assembly.position.set(1.62, 0.842, -1.02)
  assembly.rotation.y = 0.16
  const coverMat = mat(0x9a8f74, { roughness: 0.85 })
  const pageSideMat = mat(0xd6caa8, { roughness: 0.92 })
  const frontTex = reportFrontTexture2()
  const backTex = reportBackTexture2()
  const coverBottom = new THREE.Mesh(track(new THREE.BoxGeometry(0.245, 0.006, 0.325)), [
    coverMat, coverMat, coverMat,
    mat(0xc9bda0, { roughness: 0.95, bumpMap: backTex, bumpScale: 0.85, map: backTex }),
    coverMat, coverMat,
  ])
  coverBottom.position.y = 0.003
  coverBottom.castShadow = true
  coverBottom.receiveShadow = true
  const pagesBlock = new THREE.Mesh(track(new THREE.BoxGeometry(0.235, 0.01, 0.315)), [pageSideMat, pageSideMat, pageSideMat, pageSideMat, pageSideMat, pageSideMat])
  pagesBlock.position.y = 0.011
  pagesBlock.castShadow = true
  pagesBlock.receiveShadow = true
  const coverTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.245, 0.005, 0.325)), [
    coverMat, coverMat,
    mat(0xe6dcc0, { roughness: 0.9, map: frontTex }),
    coverMat, coverMat, coverMat,
  ])
  coverTop.position.y = 0.0185
  coverTop.castShadow = true
  coverTop.receiveShadow = true
  assembly.add(coverBottom, pagesBlock, coverTop)
  // 装订线（书脊左侧三条横线）
  const threadMat = mat(0x8e2f2a, { roughness: 0.7 })
  for (const tz of [-0.1, 0, 0.1]) {
    const thread = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0016, 0.0016, 0.024, 6)), threadMat)
    thread.rotation.x = Math.PI / 2
    thread.position.set(-0.108, 0.021, tz)
    assembly.add(thread)
  }
  // 折角（背面左下角三角）：初始平贴，拨开时绕折线翻开
  const flapShape = new THREE.Shape()
  flapShape.moveTo(0, 0)
  flapShape.lineTo(0.048, 0)
  flapShape.lineTo(0, 0.048)
  flapShape.closePath()
  const flapMat = mat(0xd2c6a6, { roughness: 0.92, side: THREE.DoubleSide })
  const flap = new THREE.Mesh(track(new THREE.ShapeGeometry(flapShape)), flapMat)
  flap.rotation.x = Math.PI / 2
  flap.position.set(-0.118, 0.0002, 0.158)
  assembly.add(flap)
  // 夹层照片（抽出前不可见）
  const innerPhoto = new THREE.Mesh(track(new THREE.BoxGeometry(0.135, 0.0015, 0.185)), [
    photoSide, photoSide, mat(0xe9e2cf, { roughness: 0.85, map: photoTexture() }), photoSide, photoSide, photoSide,
  ])
  innerPhoto.position.set(0, 0.0075, 0)
  innerPhoto.visible = false
  assembly.add(innerPhoto)
  group.add(assembly)
  // 替换原简易年报：隐藏旧 mesh 并从可选列表移除
  if (station.objects.report && station.objects.report !== assembly) {
    station.objects.report.visible = false
    const idx = station.pickables.indexOf(station.objects.report)
    if (idx >= 0) station.pickables.splice(idx, 1)
  }
  for (const m of [coverTop, pagesBlock, coverBottom]) {
    m.userData.interactId = 'report'
    station.pickables.push(m)
  }
  station.objects.report = assembly
  station.objects.photo = photo
  station.objects.tape = cassette

  // 新道具的可交互登记
  const reg = (id, meshes) => { for (const m of meshes) { m.userData.interactId = id; station.pickables.push(m) } }
  reg('board', [board])
  reg('deck', [reels[0]])
  reg('photo', [photo])
  reg('tape', [cassette])

  const state = { lamp: false, fan: false, monitor: false, tapeIn: false, lampLevel: 0 }
  const api = {
    group,
    assembly,
    photo,
    innerPhoto,
    flap,
    cassette,
    reels,
    deckLedMat,
    boardLedMat,
    markMat,
    coverBottom,
    cabinetLamp,
    lampShadeMat,
    cabBulbMat,
    setPower({ lamp, fan, monitor }) {
      state.lamp = lamp
      state.fan = fan
      state.monitor = monitor
      cabinetLamp.intensity = lamp ? 4.8 : 0
      lampShadeMat.emissiveIntensity = lamp ? 0.5 : 0.02
      cabBulbMat.emissiveIntensity = lamp ? 1.5 : 0.04
      markMat.emissiveIntensity = lamp ? 0.42 : 0.06
      boardLedMat.emissiveIntensity = monitor ? 1.1 : 0
    },
    setTapeIn(on) {
      state.tapeIn = on
      cassette.visible = !on
      deckLedMat.emissiveIntensity = on ? 1.2 : 0
    },
    setPhotoOnDesk(on) {
      photo.visible = on
    },
    update(dt) {
      if (state.fan) fanBlades.rotation.z += dt * 9
      if (state.tapeIn) {
        for (const r of reels) r.rotation.y += dt * 2.6
      }
      // 折角轻颤：未拨开时静止；拨开后由序章控制器改 flap.rotation.z
      // 柜灯微闪（接触不良感）
      if (state.lamp) cabinetLamp.intensity = 4.8 + Math.sin(performance.now() * 0.012) * 0.18
    },
    dispose() {
      scene.remove(group)
      for (const item of disposables) item.dispose?.()
    },
  }
  return api
}
