import * as THREE from 'three'
import { makeBox } from '../engine/collision.js'
import {
  wallTexture, skirtTexture, woodTexture, floorTexture, metalTexture,
  calendarTexture, clockTexture, chartTexture, documentTexture,
  enamelTexture, dialTexture, labelTexture, reportBackTexture, noteTexture, softDotTexture,
} from './textures.js'

// 旧气象站办公室：程序化几何 + 怀旧配色（方案 §7）。
// 内部空间：x ∈ [-3.5, 3.5]，z ∈ [-1.7, 1.7]，层高 3.1；窗在前墙。
export function buildStation(scene, quality, camera) {
  const group = new THREE.Group()
  scene.add(group)
  const disposables = []
  const colliders = []
  const pickables = []
  const occluders = []
  const tweens = []
  const state = { lampOn: true, drawerOpen: false, radioOn: false, phoneHeld: false }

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
  // 玻璃雨痕：滑落的水滴与拖尾，闪电时被照亮
  const glassRainUniforms = { uTime: { value: 0 }, uFlash: { value: 0 } }
  const glassRainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: glassRainUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uFlash;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float dropLayer(vec2 uv, vec2 scale, float speedBase) {
        vec2 g = uv * scale;
        // 每一行错开半格，避免水滴排成整齐的亮钉阵列
        g.x += floor(g.y) * 0.37;
        vec2 cell = floor(g);
        vec2 f = fract(g);
        float rnd = hash(cell);
        float speed = speedBase * (0.5 + rnd);
        float y = fract(uTime * speed + rnd * 7.31);
        vec2 dropPos = vec2(0.25 + rnd * 0.5, y * 1.4 - 0.2);
        vec2 d = (f - dropPos) * vec2(2.2, 1.0);
        float drop = smoothstep(0.12, 0.04, length(d)) * (0.45 + 0.55 * rnd);
        // 拖尾只出现在水滴正上方的一条细窄竖带里
        float dy = f.y - dropPos.y;
        float trail = smoothstep(0.02, 0.06, dy) * (1.0 - smoothstep(0.06, 0.3, dy));
        float tailMask = smoothstep(0.15, 0.03, abs(f.x - dropPos.x));
        return drop + trail * tailMask * 0.5;
      }
      void main() {
        float a = dropLayer(vUv, vec2(7.0, 9.0), 0.5);
        a += dropLayer(vUv + vec2(0.37, 0.11), vec2(11.0, 15.0), 0.75) * 0.55;
        a += 0.05;
        vec3 col = vec3(0.55, 0.67, 0.8) * (1.0 + uFlash * 2.5);
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * 0.42);
      }
    `,
  })
  const glassRain = new THREE.Mesh(track(new THREE.PlaneGeometry(1.7, 1.42)), glassRainMat)
  glassRain.position.set(0.4, 1.65, -1.775)
  glassRain.renderOrder = 2
  group.add(glassRain)

  // 窗帘（两侧布帘，顶端固定、底部渐大的褶皱，update 中轻微摆动）
  const curtainMat = mat(0x5a6a60, { roughness: 1, side: THREE.DoubleSide })
  const curtains = []
  for (const cx of [-0.62, 1.42]) {
    const geo = track(new THREE.PlaneGeometry(0.62, 1.52, 16, 12))
    const posAttr = geo.attributes.position
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i)
      const py = posAttr.getY(i)
      // 顶部（py 接近 +0.76）固定在杆上，向下褶皱逐渐展开
      const hang = (0.76 - py) / 1.52
      posAttr.setZ(i, Math.sin(px * 30 + 1.3) * 0.022 * hang)
    }
    geo.computeVertexNormals()
    const curtain = new THREE.Mesh(geo, curtainMat)
    curtain.position.set(cx, 1.6, -1.64)
    curtain.castShadow = true
    curtain.receiveShadow = true
    group.add(curtain)
    curtains.push(curtain)
  }
  // 窗帘杆与挂钩
  cylinder(0.012, 0.012, 2.2, brassMat, 0.4, 2.42, -1.68, [0, 0, Math.PI / 2], 10)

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
  // 远景剪影层
  for (const [bx, bw, bh] of [[-6, 3.4, 2.3], [-1.4, 4.2, 3.2], [3.4, 3.6, 2.6], [7.4, 3.2, 1.9]]) {
    box(bw, bh, 0.6, mat(0x080c10, { roughness: 1 }), bx, bh / 2, -9.7, { cast: false, receive: false })
  }
  // 近景楼与亮窗
  for (const [bx, bw, bh] of [[-3.6, 1.6, 1.9], [3.4, 1.8, 2.2]]) {
    box(bw, bh, 0.5, mat(0x1a232b, { roughness: 1 }), bx, bh / 2, -6.1, { cast: false, receive: false })
  }
  const dotMat = basicMat(0xd8a45c)
  for (const [dx, dy] of [[-4.8, 1.6], [-4.3, 0.9], [-2.6, 2.4], [-2.2, 1.2], [0.4, 1.8], [2.8, 2.1], [2.4, 0.8], [5.1, 1.4], [-3.7, 1.5], [-3.4, 0.8], [3.6, 1.9], [3.9, 1.1], [3.3, 0.6]]) {
    plane(0.09, 0.11, dotMat, dx, dy, -6.02)
  }
  // 绿色灯牌
  plane(0.5, 0.22, basicMat(0x1d4a38), -4.1, 2.1, -6.05)
  // 江面与倒影光柱
  plane(16, 1.1, basicMat(0x0c1820), 0.4, 0.3, -8.8)
  for (const rx of [-3.2, -1.2, 0.8, 3.0]) {
    plane(0.12, 0.85, mat(0x3a5866, { transparent: true, opacity: 0.22, roughness: 1 }), rx, 0.5, -8.79)
  }
  // 江边航标灯（红色闪烁）
  const beaconMat = basicMat(0xff4438)
  const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.05, 10, 8)), beaconMat)
  beacon.position.set(5.6, 0.55, -7.2)
  group.add(beacon)
  cylinder(0.035, 0.045, 3.0, mat(0x20242a, { roughness: 0.7 }), -1.9, 1.5, -4.9)
  box(0.34, 0.1, 0.16, mat(0x20242a, { roughness: 0.7 }), -1.9, 3.02, -4.9)
  const streetGlow = new THREE.PointLight(0xd8b46a, 22, 12, 1.8)
  streetGlow.position.set(-1.9, 2.95, -4.8)
  group.add(streetGlow)

  // ---------- 灯光 ----------
  group.add(new THREE.HemisphereLight(0x27343a, 0x141a16, 0.72))
  // 窗外城市冷光补光：让房间暗部与柜子内侧仍可辨认
  const cityGlow = new THREE.PointLight(0x6f8ba0, 5.6, 10, 1.8)
  cityGlow.position.set(-0.8, 2.0, -0.4)
  group.add(cityGlow)
  // 档案柜一侧的弱冷光：不靠闪电也能认出柜牌与抽屉编号
  const cabinetFill = new THREE.PointLight(0x8fa3b5, 2.4, 6, 1.8)
  cabinetFill.position.set(-2.0, 1.8, 0.35)
  group.add(cabinetFill)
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

  // 电话（拨号盘结构 + 听筒 + 电话线）
  const phoneBodyMat = mat(0x3a342c, { roughness: 0.42 })
  const phoneGroup = new THREE.Group()
  const phoneBase = box(0.26, 0.075, 0.2, phoneBodyMat, 2.2, 0.8475, -1.28)
  // 斜置拨号盘：指孔与指档
  const dialAssembly = new THREE.Group()
  dialAssembly.position.set(2.2, 0.895, -1.245)
  dialAssembly.rotation.x = -0.85
  const dialPlate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 24)), mat(0x5c564c, { roughness: 0.5 }))
  dialAssembly.add(dialPlate)
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + 0.25
    const hole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0068, 0.0068, 0.014, 10)), mat(0x0c0b09, { roughness: 0.8 }))
    hole.position.set(Math.sin(angle) * 0.032, 0.008, Math.cos(angle) * 0.032)
    dialAssembly.add(hole)
  }
  const fingerStop = new THREE.Mesh(track(new THREE.BoxGeometry(0.012, 0.012, 0.05)), mat(0xc0b490, { roughness: 0.4, metalness: 0.4 }))
  fingerStop.position.set(0.052, 0.008, 0.012)
  dialAssembly.add(fingerStop)
  group.add(dialAssembly)
  // 搁叉与听筒
  const cradleL = box(0.02, 0.035, 0.05, phoneBodyMat, 2.12, 0.897, -1.3)
  const cradleR = box(0.02, 0.035, 0.05, phoneBodyMat, 2.28, 0.897, -1.3)
  const handset = new THREE.Group()
  const handsetBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.23, 0.028, 0.05)), mat(0x2e2924, { roughness: 0.5 }))
  handset.add(handsetBar)
  for (const sx of [-0.115, 0.115]) {
    const cap = new THREE.Mesh(track(new THREE.SphereGeometry(0.031, 12, 10)), mat(0x2e2924, { roughness: 0.5 }))
    cap.position.set(sx, -0.006, 0)
    cap.scale.set(1, 0.75, 1)
    handset.add(cap)
  }
  handset.position.set(2.2, 0.935, -1.3)
  group.add(handset)
  // 卷曲线材：机身左侧 → 桌面下垂 → 听筒端
  const phoneCord = new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.09, 0.835, -1.36),
    new THREE.Vector3(2.02, 0.795, -1.32),
    new THREE.Vector3(2.0, 0.825, -1.22),
    new THREE.Vector3(2.07, 0.9, -1.24),
    new THREE.Vector3(2.11, 0.938, -1.295),
  ]), 40, 0.0065, 6)), mat(0x141210, { roughness: 0.7 }))
  group.add(phoneCord)
  phoneGroup.add(phoneBase, cradleL, cradleR)
  group.add(phoneGroup)

  // ---------- 听筒拿起/放回与动态电话线 ----------
  const handsetRest = { position: handset.position.clone(), quaternion: handset.quaternion.clone() }
  let phoneK = 0        // 0 = 搁在搁叉上，1 = 拿在耳边
  let phoneTarget = 0
  let phoneHooks = {}
  let cordDirty = false
  const tmpVec = new THREE.Vector3()
  const tmpDir = new THREE.Vector3()
  const tmpQuat = new THREE.Quaternion()
  const cordRestEnd = new THREE.Vector3(2.11, 0.938, -1.295)
  const lastCordEnd = cordRestEnd.clone()

  function rebuildCord(endWorld) {
    lastCordEnd.copy(endWorld)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.09, 0.835, -1.36),
      new THREE.Vector3(2.02, 0.795, -1.32),
      new THREE.Vector3(2.0, 0.825, -1.22),
      new THREE.Vector3(2.06, 0.89, -1.25),
      endWorld.clone(),
    ])
    const geo = new THREE.TubeGeometry(curve, 40, 0.0065, 6)
    phoneCord.geometry.dispose()
    phoneCord.geometry = geo
  }

  function togglePhone(hooks = {}) {
    state.phoneHeld = !state.phoneHeld
    phoneTarget = state.phoneHeld ? 1 : 0
    phoneHooks = hooks
  }

  // 电话铃响：听筒在搁叉上震动（声音由调用方触发）
  function ringPhone(duration = 1.0) {
    tween(duration, k => {
      const jitter = Math.sin(k * 60) * 0.004 * (1 - k * 0.3)
      handset.position.set(handsetRest.position.x + jitter, handsetRest.position.y, handsetRest.position.z + jitter * 0.6)
    }, () => handset.position.copy(handsetRest.position))
  }

  // 年报（可拿起细看）：正面公文排版，背面留有照片压痕（需转动角度借光才看清）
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
      mat(0xc9bda0, { roughness: 0.95, bumpMap: reportBackTexture(), bumpScale: 0.85 }),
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
  const cabinetBody = box(0.55, 1.34, 0.6, cabinetMat, -2.7, 0.67, -1.3)
  // 抽屉：可拉开的真实空腔，内部放有三件物品
  const drawerGroup = new THREE.Group()
  const drawerFront = box(0.47, 0.28, 0.03, cabinetMat, -2.7, 1.11, -0.985)
  const drawerHandle = box(0.16, 0.03, 0.02, brassMat, -2.7, 1.11, -0.96)
  const trayMat = mat(0x3a4943, { roughness: 0.75 })
  const trayBottom = box(0.44, 0.012, 0.4, trayMat, -2.7, 0.965, -1.22)
  const trayLeft = box(0.012, 0.14, 0.4, trayMat, -2.915, 1.04, -1.22)
  const trayRight = box(0.012, 0.14, 0.4, trayMat, -2.485, 1.04, -1.22)
  const trayBack = box(0.44, 0.14, 0.012, trayMat, -2.7, 1.04, -1.415)
  drawerGroup.add(drawerFront, drawerHandle, trayBottom, trayLeft, trayRight, trayBack)
  group.add(drawerGroup)
  // 抽屉内物品一：回形针盒与散落的回形针
  const clipBox = box(0.06, 0.022, 0.045, mat(0x4a545c, { roughness: 0.4, metalness: 0.6 }), -2.83, 0.982, -1.3)
  drawerGroup.add(clipBox)
  for (let i = 0; i < 3; i++) {
    const clip = new THREE.Mesh(track(new THREE.TorusGeometry(0.0075, 0.0016, 6, 12)), mat(0xaab2b8, { roughness: 0.35, metalness: 0.7 }))
    clip.position.set(-2.83 + (i - 1) * 0.008, 0.996, -1.3)
    clip.rotation.x = Math.PI / 2
    clip.rotation.z = i * 0.6
    drawerGroup.add(clip)
  }
  // 物品二：半截铅笔（放在便签左侧、抽屉中部，越过前板可见）
  const trayPencil = cylinder(0.009, 0.009, 0.11, mat(0xe8b24a, { roughness: 0.5 }), -2.85, 0.981, -1.18, [0, 0.35, Math.PI / 2], 6)
  drawerGroup.add(trayPencil)
  // 物品三：值班便签（可拿起细看）
  const notePaper = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.095, 0.0015, 0.12)),
    [
      mat(0xd8cdb0, { roughness: 0.95 }), mat(0xd8cdb0, { roughness: 0.95 }),
      mat(0xe9dfc2, { roughness: 0.95, map: noteTexture() }),
      mat(0xcabf9e, { roughness: 0.95 }), mat(0xcabf9e, { roughness: 0.95 }), mat(0xcabf9e, { roughness: 0.95 }),
    ],
  )
  notePaper.position.set(-2.66, 0.982, -1.28)
  notePaper.rotation.z = 0.28
  drawerGroup.add(notePaper)
  box(0.47, 0.28, 0.03, cabinetMat, -2.7, 0.78, -0.985)
  box(0.16, 0.03, 0.02, brassMat, -2.7, 0.78, -0.96)
  colliders.push(makeBox(-2.7, -1.3, 0.3, 0.33))
  occluders.push(drawerFront, cabinetBody, trayLeft, trayRight, trayBack, trayBottom)
  // 柜门编号标签（微自发光，暗处仍可读）
  const labelTex = labelTexture('气象档案', '编号 03')
  plane(0.15, 0.072, mat(0xd8cdb0, { roughness: 0.9, map: labelTex, emissive: 0xffffff, emissiveMap: labelTex, emissiveIntensity: 0.34 }), -2.7, 1.29, -0.982)
  // 柜顶：搪瓷缸与文件袋
  cylinder(0.045, 0.04, 0.1, mat(0xdfe3dc, { roughness: 0.35, map: enamelTexture() }), -2.58, 1.39, -1.18)
  cylinder(0.037, 0.037, 0.008, mat(0x2a2620, { roughness: 1 }), -2.58, 1.439, -1.18)
  box(0.3, 0.06, 0.22, mat(0x6e5a3e, { roughness: 0.9 }), -2.5, 1.37, -1.38)
  // 暖水瓶（铁壳、软木塞、提手）
  const thermos = new THREE.Group()
  thermos.position.set(-2.86, 1.34, -1.46)
  const thermosShell = new THREE.Mesh(track(new THREE.CylinderGeometry(0.072, 0.078, 0.33, 18)), mat(0x46403a, { roughness: 0.4, metalness: 0.55, map: metalTexture() }))
  thermosShell.position.y = 0.165
  thermosShell.castShadow = true
  const thermosCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.072, 0.072, 0.025, 18)), mat(0x3a352e, { roughness: 0.4, metalness: 0.5 }))
  thermosCap.position.y = 0.34
  const thermosStopper = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.045, 0.05, 12)), mat(0xa08050, { roughness: 0.9 }))
  thermosStopper.position.y = 0.375
  const thermosHandle = new THREE.Mesh(track(new THREE.TorusGeometry(0.075, 0.008, 6, 14, Math.PI * 1.2)), mat(0x3a352e, { roughness: 0.4, metalness: 0.5 }))
  thermosHandle.position.set(0.075, 0.24, 0)
  thermosHandle.rotation.y = Math.PI / 2
  thermosHandle.rotation.z = 0.4
  thermos.add(thermosShell, thermosCap, thermosStopper, thermosHandle)
  group.add(thermos)
  // 铅笔与橡皮头
  cylinder(0.007, 0.007, 0.13, mat(0xc89540, { roughness: 0.6 }), 2.32, 0.845, -0.98, [0, 0, Math.PI / 2], 6)
  const tipCone = new THREE.Mesh(track(new THREE.ConeGeometry(0.007, 0.02, 6)), mat(0xd8c090, { roughness: 0.7 }))
  tipCone.position.set(2.25, 0.845, -0.98)
  tipCone.rotation.z = Math.PI / 2
  group.add(tipCone)
  cylinder(0.008, 0.008, 0.02, mat(0xc06a72, { roughness: 0.7 }), 2.395, 0.845, -0.98, [0, 0, Math.PI / 2], 8)

  // ---------- 边桌与收音机 ----------
  box(0.5, 0.04, 0.5, darkWood, -1.2, 0.62, -1.35)
  for (const [lx, lz] of [[-1.4, -1.55], [-1.0, -1.55], [-1.4, -1.15], [-1.0, -1.15]]) {
    box(0.045, 0.6, 0.045, darkWood, lx, 0.31, lz)
  }
  colliders.push(makeBox(-1.2, -1.35, 0.27, 0.27))
  const radioBody = box(0.44, 0.26, 0.16, mat(0x6f5842, { roughness: 0.7 }), -1.2, 0.77, -1.33)
  // 木壳包角
  for (const [rx, rz] of [[-1.395, -1.245], [-1.005, -1.245]]) {
    box(0.03, 0.27, 0.03, mat(0x3a2c1e, { roughness: 0.6 }), rx, 0.77, rz)
  }
  // 喇叭格栅
  for (let i = 0; i < 7; i++) {
    box(0.012, 0.17, 0.01, mat(0x241d15, { roughness: 0.75 }), -1.35 + i * 0.024, 0.77, -1.248)
  }
  // 刻度盘面板（微自发光，暗处可读）与调谐指示灯
  const dialTex = dialTexture()
  plane(0.13, 0.05, mat(0x141210, { roughness: 0.6, map: dialTex, emissive: 0xffffff, emissiveMap: dialTex, emissiveIntensity: 0.5 }), -1.14, 0.838, -1.246)
  const dialMat = mat(0x5c1414, { emissive: 0xd8b46a, emissiveIntensity: 0 })
  const dial = cylinder(0.016, 0.016, 0.02, dialMat, -1.13, 0.79, -1.244, [Math.PI / 2, 0, 0])
  // 双旋钮
  cylinder(0.02, 0.02, 0.02, brassMat, -1.16, 0.72, -1.244, [Math.PI / 2, 0, 0])
  cylinder(0.02, 0.02, 0.02, brassMat, -1.07, 0.72, -1.244, [Math.PI / 2, 0, 0])
  const radioGroup = new THREE.Group()
  radioGroup.add(radioBody, dial)
  group.add(radioGroup)
  // 收音机电源线沿墙接入插座
  const radioCord = new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.24, 0.73, -1.4),
    new THREE.Vector3(-1.34, 0.28, -1.05),
    new THREE.Vector3(-1.36, 0.025, -0.4),
    new THREE.Vector3(-1.36, 0.02, 1.3),
    new THREE.Vector3(-1.33, 0.1, 1.62),
  ]), 48, 0.007, 6)), mat(0x1c1a16, { roughness: 0.7 }))
  group.add(radioCord)
  // 墙脚插座
  const socket = box(0.09, 0.13, 0.016, mat(0xd8d3c2, { roughness: 0.6 }), -1.33, 0.16, 1.683, { cast: false })
  cylinder(0.006, 0.006, 0.008, mat(0x1c1a16, { roughness: 0.8 }), -1.355, 0.17, 1.675, [Math.PI / 2, 0, 0], 8)
  cylinder(0.006, 0.006, 0.008, mat(0x1c1a16, { roughness: 0.8 }), -1.305, 0.17, 1.675, [Math.PI / 2, 0, 0], 8)
  // 门边电灯开关
  box(0.016, 0.09, 0.07, mat(0xd8d3c2, { roughness: 0.6 }), 3.482, 1.18, 0.35, { cast: false })
  box(0.02, 0.03, 0.024, mat(0xe8e2cc, { roughness: 0.5 }), 3.476, 1.185, 0.35)
  // 台灯电线
  const lampCord = new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.02, 0.82, -1.3),
    new THREE.Vector3(1.04, 0.8, -1.05),
    new THREE.Vector3(1.1, 0.015, -0.6),
    new THREE.Vector3(1.6, 0.012, -0.55),
    new THREE.Vector3(2.6, 0.012, -0.75),
    new THREE.Vector3(3.4, 0.1, -0.72),
  ]), 56, 0.006, 6)), mat(0x1c1a16, { roughness: 0.7 }))
  group.add(lampCord)
  box(0.016, 0.11, 0.08, mat(0xd8d3c2, { roughness: 0.6 }), 3.482, 0.18, -0.72, { cast: false })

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
  // 门后红伞：布面褶皱 + 八根伞骨 + 弯钩伞柄
  const umbrellaGroup = new THREE.Group()
  const shaft = cylinder(0.014, 0.014, 1.0, mat(0x2c2620, { roughness: 0.6 }), 3.22, 0.5, 1.38)
  const hook = new THREE.Mesh(track(new THREE.TorusGeometry(0.05, 0.012, 8, 16, Math.PI)), mat(0x2c2620, { roughness: 0.55 }))
  hook.position.set(3.22, 0.055, 1.38)
  hook.rotation.z = Math.PI
  group.add(hook)
  const canopyGeo = track(new THREE.ConeGeometry(0.42, 0.32, 28, 1, true))
  const canopyPos = canopyGeo.attributes.position
  for (let i = 0; i < canopyPos.count; i++) {
    const px = canopyPos.getX(i)
    const pz = canopyPos.getZ(i)
    const angle = Math.atan2(pz, px)
    const fold = 1 + 0.05 * Math.sin(angle * 8)
    canopyPos.setX(i, px * fold)
    canopyPos.setZ(i, pz * fold)
  }
  canopyGeo.computeVertexNormals()
  const canopy = new THREE.Mesh(canopyGeo, mat(0x8e2f2a, { roughness: 0.55, side: THREE.DoubleSide }))
  canopy.position.set(3.22, 1.14, 1.38)
  canopy.castShadow = true
  group.add(canopy)
  const canopyTip = new THREE.Mesh(track(new THREE.SphereGeometry(0.018, 10, 8)), mat(0x2c2620, { roughness: 0.5 }))
  canopyTip.position.set(3.22, 1.305, 1.38)
  group.add(canopyTip)
  const apex = new THREE.Vector3(3.22, 1.285, 1.38)
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2
    const edge = new THREE.Vector3(3.22 + Math.cos(angle) * 0.42, 0.985, 1.38 + Math.sin(angle) * 0.42)
    const dir = edge.clone().sub(apex)
    const len = dir.length()
    const rib = new THREE.Mesh(track(new THREE.CylinderGeometry(0.004, 0.004, len, 6)), mat(0x3a342c, { roughness: 0.5, metalness: 0.3 }))
    rib.position.copy(apex).addScaledVector(dir, 0.5)
    rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    rib.castShadow = true
    group.add(rib)
  }
  colliders.push(makeBox(3.2, 1.4, 0.16, 0.18))

  // 地毯与顶灯（熄灭的老式灯管，偶尔接触不良地闪几下）
  box(2.4, 0.012, 1.5, mat(0x5e2f2c, { roughness: 1 }), 0.2, 0.006, 0.3, { cast: false })
  cylinder(0.01, 0.01, 0.25, mat(0x20242a), 0, 2.98, 0.2, null, 8)
  const ceilingShade = new THREE.Mesh(track(new THREE.ConeGeometry(0.22, 0.18, 16)), mat(0x2a2a26, { roughness: 0.7 }))
  ceilingShade.position.set(0, 2.86, 0.2)
  ceilingShade.castShadow = true
  group.add(ceilingShade)
  const tubeMat = mat(0x23282c, { emissive: 0xdfe8e8, emissiveIntensity: 0 })
  cylinder(0.016, 0.016, 0.72, tubeMat, 0, 2.75, 0.2, [0, 0, Math.PI / 2], 10)
  const tubeLight = new THREE.PointLight(0xdfe8e8, 0, 7, 1.8)
  tubeLight.position.set(0, 2.68, 0.2)
  group.add(tubeLight)
  let nextFlicker = 6 + Math.random() * 10
  let flickerT = 0

  // 空气浮尘
  const dustCount = 130
  const dustGeo = track(new THREE.BufferGeometry())
  const dustPos = new Float32Array(dustCount * 3)
  const dustData = []
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = -2.8 + Math.random() * 5.6
    dustPos[i * 3 + 1] = 0.4 + Math.random() * 2.2
    dustPos[i * 3 + 2] = -1.4 + Math.random() * 2.8
    dustData.push({ vy: 0.012 + Math.random() * 0.02, phase: Math.random() * Math.PI * 2 })
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
  const dust = new THREE.Points(dustGeo, track(new THREE.PointsMaterial({ color: 0xd8cfb8, size: 0.024, map: softDotTexture(), transparent: true, opacity: 0.26, depthWrite: false, alphaTest: 0.02 })))
  group.add(dust)

  // ---------- 交互登记 ----------
  const interactMeshes = {
    lamp: [shade, bulb],
    phone: [phoneBase, handsetBar, dialPlate],
    report: [report],
    note: [notePaper],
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
    secondHand.rotation.z = (s / 60) * Math.PI * 2
    minuteHand.rotation.z = (m / 60) * Math.PI * 2
    hourHand.rotation.z = (h / 12) * Math.PI * 2
  }

  // 接触不良的老式灯管：偶尔猛闪几下，然后熄灭
  function stepFlicker(dt) {
    if (flickerT > 0) {
      flickerT -= dt
      const k = Math.max(flickerT, 0) / 0.55
      const level = Math.abs(Math.sin(flickerT * 34)) * k
      tubeLight.intensity = level * 1.5
      tubeMat.emissiveIntensity = level * 1.2
    } else {
      tubeLight.intensity = 0
      tubeMat.emissiveIntensity = 0
      nextFlicker -= dt
      if (nextFlicker <= 0) {
        flickerT = 0.55
        nextFlicker = 7 + Math.random() * 16
      }
    }
  }

  let stationTime = 0

  function stepDust(dt) {
    const pos = dustGeo.attributes.position
    for (let i = 0; i < dustCount; i++) {
      const d = dustData[i]
      let y = pos.getY(i) - d.vy * dt
      if (y < 0.35) y = 2.6
      pos.setY(i, y)
      pos.setX(i, pos.getX(i) + Math.sin(stationTime * 0.4 + d.phase) * 0.01 * dt)
    }
    pos.needsUpdate = true
  }

  return {
    group,
    colliders,
    occluders,
    pickables,
    state,
    objects: { report, notePaper, handset, handsetBar },
    lights: { lampLight, bulbMat, dialMat, moon, lightning, streetGlow, tubeLight, tubeMat },
    setLamp(on) {
      state.lampOn = on
      lampLight.intensity = on ? 6 : 0
      bulbMat.emissiveIntensity = on ? 1.6 : 0.06
      shadeMat.emissiveIntensity = on ? 0.35 : 0.03
    },
    // 演出用：按比例调台灯亮度（1 = 正常）
    setLampLevel(level) {
      if (!state.lampOn) return
      lampLight.intensity = 6 * level
      bulbMat.emissiveIntensity = 1.6 * level
      shadeMat.emissiveIntensity = 0.35 * level
    },
    setDrawer(open) {
      state.drawerOpen = open
      const from = drawerGroup.position.z
      const to = open ? 0.4 : 0
      tween(0.4, k => { drawerGroup.position.z = from + (to - from) * k })
    },
    // 便签仅在抽屉完全拉开（非拉动中、非关闭）时才可取
    isNoteAvailable() {
      return state.drawerOpen && drawerGroup.position.z > 0.396
    },
    setRadioDial(on) {
      dialMat.emissiveIntensity = on ? 1.1 : 0
    },
    togglePhone,
    ringPhone,
    // 调试/测试：电话线末端与听筒端点的世界坐标（仅开发态暴露）
    ...(import.meta.env.DEV ? {
      getPhoneCordEnd() {
        return {
          cord: lastCordEnd.clone(),
          handset: handset.localToWorld(new THREE.Vector3(-0.115, -0.006, 0)),
        }
      },
    } : {}),
    update(dt, env = {}) {
      this.t = (this.t || 0) + dt
      this.motion = env.motion || 'full'
      stationTime = this.t
      stepTweens(dt)
      // 听筒动画：拿起后跟随相机前方，放回时收回搁叉；电话线末端实时跟随
      if (phoneK !== phoneTarget) {
        const dir = Math.sign(phoneTarget - phoneK)
        phoneK = Math.max(0, Math.min(1, phoneK + dir * dt / 0.7))
        cordDirty = true
      }
      if (phoneK > 0.001) {
        camera.getWorldPosition(tmpVec)
        camera.getWorldDirection(tmpDir)
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
        const targetPos = tmpVec.clone()
          .addScaledVector(tmpDir, 0.42)
          .addScaledVector(right, 0.12)
          .addScaledVector(up, -0.12)
        handset.position.lerpVectors(handsetRest.position, targetPos, phoneK)
        handset.quaternion.slerpQuaternions(handsetRest.quaternion, camera.getWorldQuaternion(tmpQuat), phoneK)
        const endWorld = handset.localToWorld(new THREE.Vector3(-0.115, -0.006, 0))
        // 听筒拿起/移动期间每帧重建电话线，线端始终连着听筒（相机转向时也不脱开）
        rebuildCord(endWorld)
        cordDirty = false
        if (phoneK >= 0.999 && phoneTarget === 1) {
          phoneK = 1
          if (!phoneHooks.announced) {
            phoneHooks.announced = true
            phoneHooks.audio?.beeps?.()
            phoneHooks.caption?.('听筒里只有忙音——可刚才，明明响过三声轻响。')
          }
        }
      } else if (cordDirty) {
        rebuildCord(cordRestEnd)
        cordDirty = false
      }
      stepClock()
      stepFlicker(dt)
      const full = env.motion !== 'reduced'
      if (full) {
        // 窗帘随穿堂风轻微摆动，浮尘在灯光下缓慢漂移
        for (let i = 0; i < curtains.length; i++) {
          curtains[i].rotation.x = Math.sin(this.t * 0.8 + i * 1.7) * 0.012
          curtains[i].rotation.z = Math.sin(this.t * 0.5 + i) * 0.008
        }
        stepDust(dt)
        glassRainUniforms.uTime.value += dt
      } else {
        glassRainUniforms.uTime.value += dt * 0.3
      }
      glassRainUniforms.uFlash.value = env.flash || 0
      beacon.visible = (this.t % 1.6) < 0.9
    },
    dispose() {
      scene.remove(group)
      for (const item of disposables) item.dispose?.()
    },
  }
}
