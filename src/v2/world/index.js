import * as THREE from 'three'
import { buildStation } from './station.js'
import { RainSystem } from './rain.js'
import { SoundScape } from './audio.js'
import { FirstPersonControls } from './controls.js'
import { InteractionSystem } from './interact.js'
import { InspectSystem } from './inspect.js'
import { IntroCinematic } from './intro.js'

// 世界入口：场景、雨幕、音效、控制、交互与实物检查的组装层。
export function createWorld(engine, settings, handlers) {
  const ref = { current: settings }
  engine.scene.fog = new THREE.FogExp2(0x0a1416, engine.quality.fogDensity)
  engine.camera.position.set(0.4, 1.62, 1.2)
  engine.camera.rotation.order = 'YXZ'
  // 相机需加入场景，检查模式的随行光与手持物件才会渲染。
  engine.scene.add(engine.camera)

  const station = buildStation(engine.scene, engine.quality, engine.camera)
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
  const interact = new InteractionSystem({
    camera: engine.camera,
    getTargets: () => station.pickables,
    getOccluders: () => station.occluders,
    getForcedPrompt: () => (station.state.phoneHeld ? actions.phone : null),
    onPrompt: handlers.onPrompt,
  })
  const inspect = new InspectSystem({ camera: engine.camera, canvas: engine.canvas })
  inspect.setPowered(station.state.lampOn)
  // 检查模式在独立叠加场景渲染，深度与主场景隔离
  engine.overlayRender = renderer => inspect.render(renderer)
  const intro = new IntroCinematic({
    camera: engine.camera,
    controls,
    audio,
    station,
    onVeil: handlers.onVeil,
    getMotion: () => ref.current.motion,
    onDone: () => {
      controls.setPaused(false)
      interact.setPaused(false)
      handlers.onIntroDone?.()
    },
  })
  audio.start()
  // 主菜单背景：缓慢呼吸的办公室实景机位
  let menuBackdrop = false
  let menuT = 0
  const menuLook = new THREE.Vector3(0.85, 1.02, -1.35)
  engine.updatables.push(
    rain.update.bind(rain),
    dt => station.update(dt, { flash: rain.flashLevel || 0, motion: ref.current.motion }),
    controls.update.bind(controls),
    interact.update.bind(interact),
    intro.update.bind(intro),
    dt => {
      if (!menuBackdrop) return
      menuT += dt
      engine.camera.position.set(
        -0.75 + Math.sin(menuT * 0.085 + 0.6) * 1.05,
        1.56 + Math.sin(menuT * 0.05) * 0.1,
        1.08 + Math.cos(menuT * 0.06) * 0.22,
      )
      engine.camera.lookAt(menuLook)
    },
  )

  const startInspect = (mesh, title) => {
    controls.setPaused(true)
    inspect.start(mesh, { title })
    handlers.onInspect?.({ title })
  }

  const endInspect = () => {
    if (!inspect.active) return
    inspect.exit()
    controls.setPaused(false)
    handlers.onInspectEnd?.()
  }

  // ---------- 交互定义 ----------
  const actions = {
    lamp: {
      get label() { return station.state.lampOn ? '关掉台灯' : '打开台灯' },
      action() {
        station.setLamp(!station.state.lampOn)
        inspect.setPowered(station.state.lampOn)
        handlers.onCaption?.(station.state.lampOn ? '暖黄的光又罩住了桌面。' : '房间暗了下来，只剩窗外的雨。')
      },
    },
    drawer: {
      get label() { return station.state.drawerOpen ? '关上抽屉' : '拉开抽屉' },
      action() {
        station.setDrawer(!station.state.drawerOpen)
        if (station.state.drawerOpen) handlers.onCaption?.('抽屉里有回形针、半截铅笔，还有一张便签。')
      },
    },
    radio: {
      get label() { return station.state.radioOn ? '关掉收音机' : '打开收音机' },
      action() {
        const on = !station.state.radioOn
        station.state.radioOn = on
        station.setRadioDial(on)
        audio.setRadio(on)
        handlers.onCaption?.(on ? '沙沙声里，传出十九年前的暴雨广播。' : '广播停了，房间里只剩雨声。')
      },
    },
    phone: {
      get label() { return station.state.phoneHeld ? '放回听筒' : '拿起听筒' },
      action() {
        if (!station.state.phoneHeld) {
          // 接听近景：锁住移动并限制视角范围，可随时按 E 放回退出
          controls.setMoveLocked(true)
          controls.setLookLimits({ yaw: controls.yaw, pitch: controls.pitch, yawRange: 0.6, pitchRange: 0.42 })
        } else {
          controls.setMoveLocked(false)
          controls.setLookLimits(null)
        }
        station.togglePhone({
          audio,
          caption: handlers.onCaption,
        })
      },
    },
    report: {
      label: '拿起年报',
      action() {
        startInspect(station.objects.report, '2003 年气象年报')
      },
    },
    note: {
      label: '拿起便签',
      // 只有抽屉完全拉开且停稳后才可取；执行时交互系统会再次校验
      available: () => station.isNoteAvailable(),
      action() {
        startInspect(station.objects.notePaper, '值班便签')
      },
    },
  }
  for (const mesh of station.pickables) {
    const action = actions[mesh.userData.interactId]
    if (action) mesh.userData.interactRef = action
  }

  // 与 station 共享同一状态对象，避免快照过期。
  const state = station.state
  rain.setLightningEnabled(settings.lightning !== false)
  const world = {
    state,
    setPaused(paused, { suspendAudio = true } = {}) {
      // 检查模式本身就是"操作冻结"状态，这里的暂停不终止进行中的检查。
      controls.setPaused(paused)
      interact.setPaused(paused)
      audio.setSuspended(paused && suspendAudio)
    },
    perform() {
      interact.perform()
    },
    // 主菜单背景镜头开关
    setMenuBackdrop(active) {
      menuBackdrop = active
      if (!active) menuT = 0
    },
    startIntro() {
      controls.setPaused(true)
      interact.setPaused(true)
      audio.start()
      intro.start()
    },
    skipIntro() {
      intro.skip()
    },
    endInspect,
    setSettings(next) {
      ref.current = next
      audio.setVolume(next.volume)
      rain.setLightningEnabled(next.lightning !== false)
      rain.applyQuality(engine.applyQuality(next.quality))
    },
    requestLock() {
      controls.requestLock()
    },
    dispose() {
      engine.updatables.length = 0
      intro.stop()
      inspect.dispose()
      controls.dispose()
      rain.dispose()
      audio.dispose()
      station.dispose()
    },
  }

  // 调试与自动化检查接口只在开发环境暴露，正式构建不携带。
  if (import.meta.env.DEV) {
    Object.assign(world, {
      rainRef: rain,
      audioRef: audio,
      stationRef: station,
      inspectRef: inspect,
      introRef: intro,
      controlsRef: controls,
      debugSeekIntro(t) {
        intro.apply(t)
        intro.time = t
      },
      debugTeleport(x, z, yaw = 0, pitch = 0) {
        engine.camera.position.set(x, 1.62, z)
        controls.yaw = yaw
        controls.pitch = pitch
        engine.camera.rotation.set(pitch, yaw, 0)
      },
      getPos() {
        return { x: engine.camera.position.x, z: engine.camera.position.z }
      },
      getRot() {
        return { yaw: controls.yaw, pitch: controls.pitch }
      },
    })
  }
  return world
}
