import * as THREE from 'three'
import { buildStation } from './station.js'
import { RainSystem } from './rain.js'
import { SoundScape } from './audio.js'
import { FirstPersonControls } from './controls.js'
import { InteractionSystem } from './interact.js'
import { InspectSystem } from './inspect.js'
import { IntroCinematic } from './intro.js'
import { buildPrologueProps } from './prologueProps.js'
import { ReconstructScene } from './reconstruct.js'
import { createPrologue } from './prologue.js'

// 世界入口：场景、雨幕、音效、控制、交互、检查与序章系统的组装层。
export function createWorld(engine, settings, handlers) {
  const ref = { current: settings }
  engine.scene.fog = new THREE.FogExp2(0x0a1416, engine.quality.fogDensity)
  engine.camera.position.set(0.4, 1.62, 1.2)
  engine.camera.rotation.order = 'YXZ'
  engine.scene.add(engine.camera)

  const station = buildStation(engine.scene, engine.quality, engine.camera)
  const props = buildPrologueProps({ scene: engine.scene, station, camera: engine.camera, quality: engine.quality })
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
  engine.overlayRender = renderer => inspect.render(renderer)

  const reconstruct = new ReconstructScene({
    onPhase: phase => handlers.onReconstructPhase?.(phase),
    onBell: () => audio.tramBell(),
    onDone: () => {
      engine.renderOverride = null
      prologue.markEndingSeen()
      handlers.onReconstructDone?.()
    },
  })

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
      prologue.markIntroSeen()
      handlers.onIntroDone?.()
    },
  })

  const startInspect = (mesh, title) => {
    controls.setPaused(true)
    inspect.start(mesh, { title })
    prologue.onInspectStart(mesh)
    handlers.onInspect?.({ title })
  }
  const endInspect = () => {
    if (!inspect.active) return
    inspect.exit()
    controls.setPaused(false)
    handlers.onInspectEnd?.()
  }
  const startReconstruct = () => {
    reconstruct.start()
    engine.renderOverride = (renderer, cam) => reconstruct.render(renderer, cam)
    controls.setPaused(true)
    interact.setPaused(true)
    handlers.onReconstructStart?.()
  }
  const prologue = createPrologue({
    station, props, audio, controls, inspect, handlers, settingsRef: ref,
    deps: {
      endInspect,
      startPhotoInspect: () => startInspect(props.photo, '旧照片'),
      startReconstruct,
    },
  })

  // ---------- 交互定义 ----------
  const actions = {
    lamp: {
      get label() { return station.state.lampOn ? '关掉台灯' : '打开台灯' },
      action() {
        station.setLamp(!station.state.lampOn)
        inspect.setPowered(station.state.lampOn)
        prologue.state.devices.lampOn = station.state.lampOn
        prologue.save()
        handlers.onCaption?.(station.state.lampOn ? '暖黄的光又罩住了桌面。' : '房间暗了下来，只剩窗外的雨。')
      },
    },
    drawer: {
      get label() { return station.state.drawerOpen ? '关上抽屉' : '拉开抽屉' },
      action() {
        station.setDrawer(!station.state.drawerOpen)
        if (station.state.drawerOpen) handlers.onCaption?.('抽屉里有回形针、半截铅笔、一张复听记号，还有一盒旧磁带。')
      },
    },
    radio: {
      label: '调谐收音机',
      action() {
        station.state.radioOn = true
        station.setRadioDial(true)
        prologue.state.devices.radioOn = true
        audio.setHum(prologue.state.facts.powerMonitor)
        prologue.setTunerOpen(true)
        handlers.onPanel?.({ type: 'tuner' })
      },
    },
    board: {
      label: '查看分配板',
      action() {
        handlers.onPanel?.({ type: 'board' })
      },
    },
    deck: {
      label: '查看试播器',
      action() {
        handlers.onCaption?.(prologue.state.devices.tapeIn
          ? '磁带在转。信号顺着线进了桌边的收音机。'
          : '试播器是空的，还缺一盘带子。')
      },
    },
    tape: {
      label: '拿起磁带',
      action() {
        startInspect(props.cassette, '旧磁带（值班监听副本）')
      },
    },
    photo: {
      label: '拿起照片',
      action() {
        startInspect(props.photo, '旧照片')
      },
    },
    phone: {
      get label() { return station.state.phoneHeld ? '放回听筒' : '拿起听筒' },
      action() {
        prologue.answerOrHangup({ audio, caption: handlers.onCaption })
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
    dt => prologue.update(dt),
    dt => reconstruct.update(dt),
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

  const state = station.state
  rain.setLightningEnabled(settings.lightning !== false)
  const world = {
    state,
    prologue,
    setPaused(paused, { suspendAudio = true } = {}) {
      controls.setPaused(paused)
      interact.setPaused(paused)
      audio.setSuspended(paused && suspendAudio)
    },
    perform() {
      interact.perform()
    },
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
    inspectZoom(delta) {
      if (inspect.active) inspect.zoom(delta)
    },
    endReconstruct() {
      if (reconstruct.active) reconstruct.stop()
      engine.renderOverride = null
      controls.setPaused(false)
      interact.setPaused(false)
      handlers.onReconstructPhase?.(null)
    },
    replayReconstruct() {
      startReconstruct()
    },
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
      prologue.dispose()
      reconstruct.dispose()
      inspect.dispose()
      controls.dispose()
      rain.dispose()
      audio.dispose()
      props.dispose()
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
      propsRef: props,
      reconstructRef: reconstruct,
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
