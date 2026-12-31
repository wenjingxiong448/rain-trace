import {
  createInitialState, hasAllFourFacts, deriveGuidance, deriveHint,
} from '../prologue/state.js'
import { saveState, clearSave } from '../prologue/store.js'

const KNOB_TARGET = 0.675
const LINES = [
  { at: 0.8, dur: 2.8, pitch: 1.06, text: '请问……十九年前的气象记录，你们还留着吗？' },
  { at: 4.1, dur: 2.1, pitch: 1.0, text: '二〇〇三年，八月十七号。' },
  { at: 6.6, dur: 2.8, pitch: 0.95, text: '我想知道，那天到底有没有下雨。' },
]
const SUBS = [
  { at: 0.3, text: '「让我们去听一听七码头的雨。」' },
  { at: 3.7, text: '[汽笛声]' },
  { at: 4.9, text: '[雨声]' },
  { at: 6.5, text: '[一声轻咳]' },
]

// 序章控制器：把事件事实、设备状态与演出串起来，所有进度变化自动存档。
export function createPrologue({ station, props, audio, controls, inspect, handlers, settingsRef, deps }) {
  const state = createInitialState()
  let exploring = false
  let ringTimer = 2.0
  let ringCount = 0
  let callActive = false
  let callT = 0
  let lineIdx = 0
  let phoneHooks = {}
  let bounceT = -1
  let tunerOpen = false
  let tunerSignal = 0
  let lockState = false
  let broadcastActive = false
  let broadcastT = 0
  let subtitle = null
  let hintLevel = 0
  let inspectAction = null
  let lastActionKey = ''
  let zoomHold = 0
  let peelT = -1
  let extractT = -1
  let saveChain = Promise.resolve()
  const restHandset = { x: 2.2, y: 0.935, z: -1.3 }
  let lastSnapKey = ''

  function getSnapshot() {
    const g = deriveGuidance(state)
    return {
      facts: { ...state.facts },
      devices: { ...state.devices, clips: { ...state.devices.clips } },
      notes: g.notes,
      hint: { ...deriveHint(state, hintLevel), level: hintLevel },
      tuner: {
        open: tunerOpen, signal: +tunerSignal.toFixed(3), locked: lockState,
        powered: state.facts.powerMonitor, subtitle, heard: state.facts.broadcastHeard,
        tapeIn: state.devices.tapeIn, knob: +state.devices.knob.toFixed(4),
      },
      inspectAction,
    }
  }

  function push(force = false) {
    const snap = getSnapshot()
    const key = JSON.stringify({ f: snap.facts, d: snap.devices, t: snap.tuner, a: snap.inspectAction, h: snap.hint.level })
    if (!force && key === lastSnapKey) return
    lastSnapKey = key
    handlers.onPrologue?.(snap)
  }

  function syncPlayer() {
    const p = controls.camera.position
    state.player = { x: p.x, z: p.z, yaw: controls.yaw, pitch: controls.pitch }
  }

  // 串行保存；序号单调递增，失败时通知界面（不假称保存成功）
  function save() {
    syncPlayer()
    state.seq += 1
    const task = saveChain.then(async () => {
      const res = await saveState(state)
      if (!res.ok && !res.stale) handlers.onSaveError?.(res.error || '写入失败')
      return res
    })
    saveChain = task.then(() => undefined, () => undefined)
    return task
  }

  function applyPower() {
    const c = state.devices.clips
    const monitor = c.a === 'monitor' || c.b === 'monitor'
    const lamp = c.a === 'lamp' || c.b === 'lamp'
    const fan = c.a === 'fan' || c.b === 'fan'
    let changed = false
    if (monitor && !state.facts.powerMonitor) { state.facts.powerMonitor = true; changed = true }
    if (lamp && !state.facts.powerCabinetLamp) { state.facts.powerCabinetLamp = true; changed = true }
    if (fan && !state.facts.powerFan) { state.facts.powerFan = true; changed = true }
    props.setPower({ lamp, fan, monitor })
    audio.setHum(monitor && state.devices.radioOn)
    return { monitor, lamp, fan, changed }
  }

  // ---------- 分配板面板 ----------
  function setClip(clipId, slot) {
    if (!['a', 'b'].includes(clipId)) return
    if (slot !== null && !['monitor', 'lamp', 'fan'].includes(slot)) return
    const clips = state.devices.clips
    if (slot !== null) {
      // 同一槽位已有接片则先拔下
      for (const other of ['a', 'b']) {
        if (other !== clipId && clips[other] === slot) clips[other] = null
      }
    }
    clips[clipId] = slot
    const res = applyPower()
    save()
    push(true)
  }

  // ---------- 电话演出 ----------
  function answerOrHangup(hooks) {
    phoneHooks = hooks || {}
    const pickingUp = !station.state.phoneHeld
    if (pickingUp) {
      controls.setMoveLocked(true)
      controls.setLookLimits({ yaw: controls.yaw, pitch: controls.pitch, yawRange: 0.6, pitchRange: 0.42 })
      if (!state.facts.callCompleted) {
        callActive = true
        callT = 0
        lineIdx = 0
      }
    } else {
      controls.setMoveLocked(false)
      controls.setLookLimits(null)
      const wasActive = callActive && !state.facts.callCompleted
      callActive = false
      if (wasActive) {
        // 提前挂断：可稍后再接（从第一句重新开始）
        ringTimer = 3.5
        ringCount = 0
      } else if (state.facts.callCompleted && !state.facts.callKnocks) {
        // 断线后的余韵：雨声空一拍、搁叉轻弹、三下机械轻叩（只触发一次）
        state.facts.callKnocks = true
        save()
        audio.rainGap()
        bounceT = 0
        for (const at of [0.28, 0.62, 0.96]) {
          setTimeout(() => audio.knock(), at * 1000)
        }
      }
    }
    station.togglePhone({ audio, caption: handlers.onCaption })
    push()
  }

  // ---------- 调谐 ----------
  function setTunerOpen(open) {
    tunerOpen = open
    if (!open) {
      audio.setTunerNoise(0)
      audio.stopBroadcast()
      broadcastActive = false
      lockState = false
      subtitle = null
    }
    push(true)
  }

  function setKnob(k) {
    state.devices.knob = Math.min(1, Math.max(0, k))
    push()
  }

  function replayBroadcast() {
    if (!(state.facts.powerMonitor && state.devices.tapeIn)) return
    audio.startBroadcast()
    broadcastT = 0
    broadcastActive = true
    lockState = true
    push()
  }

  function cycleHint() {
    hintLevel = (hintLevel + 1) % 3
    push(true)
  }

  // ---------- 检查模式上下文动作（折角 / 抽照片 / 装磁带） ----------
  function computeInspectAction() {
    const obj = inspect.active ? inspect.object : null
    if (!obj) return null
    if (obj === props.assembly) {
      if (state.facts.indentationFound && !state.facts.cornerPeeled && peelT < 0) return { type: 'peel', label: '拨开折角' }
      if (state.facts.cornerPeeled && !state.facts.photoTaken && extractT < 0) return { type: 'extract', label: '抽出照片' }
    }
    if (obj === props.cassette && !state.devices.tapeIn) return { type: 'loadTape', label: '装入试播器' }
    return null
  }

  function runInspectAction() {
    const act = inspectAction
    if (!act) return
    if (act.type === 'peel') {
      state.facts.cornerPeeled = true
      peelT = 0
      props.innerPhoto.visible = true
      save()
      handlers.onCaption?.('装订层被拨开一道缝，里面夹着一张相纸。')
    } else if (act.type === 'extract') {
      extractT = 0
    } else if (act.type === 'loadTape') {
      state.facts.tapeInserted = true
      state.devices.tapeIn = true
      props.setTapeIn(true)
      save()
      handlers.onCaption?.('磁带装进了试播器，卷轴缓缓转起来。')
      deps.endInspect()
    }
    push(true)
  }

  // 供 startInspect 调用：记录打开年报/照片
  function onInspectStart(mesh) {
    if (mesh === props.assembly && !state.facts.reportInspected) {
      state.facts.reportInspected = true
      save()
    }
    if (mesh === props.photo) zoomHold = 0
    push()
  }

  // ---------- 恢复存档 ----------
  function restore(saved) {
    Object.assign(state.facts, saved.facts)
    Object.assign(state.devices, saved.devices)
    state.devices.clips = { ...saved.devices.clips }
    state.seq = saved.seq
    // 恢复折角、夹层照片与桌面照片的可视状态，与事实严格一致
    if (state.facts.cornerPeeled) {
      props.flap.rotation.x = Math.PI / 2 - 1.95
      props.flap.rotation.y = 0.25
      props.innerPhoto.visible = !state.facts.photoTaken
    } else {
      props.flap.rotation.x = Math.PI / 2
      props.flap.rotation.y = 0
      props.innerPhoto.visible = false
    }
    peelT = state.facts.cornerPeeled ? 1.2 : -1
    extractT = -1
    station.setLamp(state.devices.lampOn)
    inspect.setPowered(state.devices.lampOn)
    station.state.radioOn = state.devices.radioOn
    station.setRadioDial(state.devices.radioOn)
    if (state.facts.photoTaken) state.devices.photoOnDesk = true
    props.setTapeIn(state.devices.tapeIn)
    props.setPhotoOnDesk(state.devices.photoOnDesk)
    applyPower()
    const p = saved.player
    const cp = Math.cos(p.pitch)
    controls.place(
      { x: p.x, y: 1.62, z: p.z },
      { x: p.x - Math.sin(p.yaw) * cp, y: 1.62 + Math.sin(p.pitch), z: p.z - Math.cos(p.yaw) * cp },
    )
    hintLevel = 0
    ringTimer = 2.0
    push(true)
  }

  function reset() {
    const fresh = createInitialState()
    Object.assign(state.facts, fresh.facts)
    Object.assign(state.devices, fresh.devices)
    state.devices.clips = { a: null, b: null }
    state.seq = 0
    callActive = false
    broadcastActive = false
    lockState = false
    ringCount = 0
    ringTimer = 2.0
    peelT = -1
    extractT = -1
    props.flap.rotation.x = Math.PI / 2
    props.flap.rotation.y = 0
    props.innerPhoto.visible = false
    props.innerPhoto.position.z = 0
    props.innerPhoto.position.y = 0.0075
    props.innerPhoto.rotation.x = 0
    props.setPhotoOnDesk(false)
    props.setTapeIn(false)
    props.setPower({ lamp: false, fan: false, monitor: false })
    station.setLamp(true)
    inspect.setPowered(true)
    station.state.radioOn = false
    station.setRadioDial(false)
    audio.setHum(false)
    push(true)
  }

  function setExploring(active) {
    exploring = active
    if (active && !state.facts.callCompleted) {
      ringTimer = Math.min(ringTimer, 2.0)
      ringCount = 0
    }
  }

  function update(dt) {
    props.update(dt)
    // 折角翻开动画
    if (peelT >= 0) {
      peelT = Math.min(1, peelT + dt / 0.6)
      const k = peelT * peelT * (3 - 2 * peelT)
      props.flap.rotation.x = Math.PI / 2 - k * 1.95
      props.flap.rotation.y = k * 0.25
      if (peelT >= 1) peelT = 1.2
    }
    // 照片滑出动画
    if (extractT >= 0) {
      extractT = Math.min(1, extractT + dt / 1.0)
      const k = extractT * extractT * (3 - 2 * extractT)
      props.innerPhoto.position.z = k * 0.34
      props.innerPhoto.position.y = 0.0075 + k * 0.07
      props.innerPhoto.rotation.x = -k * 0.22
      if (extractT >= 1) {
        extractT = -1
        state.facts.photoTaken = true
        state.devices.photoOnDesk = true
        props.innerPhoto.visible = false
        props.setPhotoOnDesk(true)
        save()
        handlers.onCaption?.('一张旧照片，被完整地抽了出来。')
        deps.endInspect()
        deps.startPhotoInspect()
      }
    }
    // 电话铃声（探索中、未接完、听筒在搁叉上）
    if (exploring && !state.facts.callCompleted && !station.state.phoneHeld && !callActive) {
      ringTimer -= dt
      if (ringTimer <= 0) {
        audio.bell(1.0)
        station.ringPhone(1.0)
        ringCount += 1
        ringTimer = ringCount < 3 ? 4.2 : 8.5
      }
    }
    // 通话台词与字幕
    if (callActive && station.state.phoneHeld && !state.facts.callCompleted) {
      callT += dt
      while (lineIdx < LINES.length && callT >= LINES[lineIdx].at) {
        const line = LINES[lineIdx]
        audio.voiceMurmur(line.dur, line.pitch)
        phoneHooks.caption?.(line.text)
        lineIdx += 1
      }
      if (callT >= LINES[LINES.length - 1].at + LINES[LINES.length - 1].dur) {
        callActive = false
        state.facts.callCompleted = true
        save()
        push(true)
      }
    }
    // 放回后的搁叉轻弹
    if (bounceT >= 0) {
      bounceT += dt
      const hs = station.objects.handset
      if (bounceT < 0.6) {
        hs.position.y = restHandset.y + Math.abs(Math.sin(bounceT * 16)) * 0.012 * (1 - bounceT / 0.6)
      } else {
        hs.position.y = restHandset.y
        bounceT = -1
      }
    }
    // 调谐与广播
    if (tunerOpen) {
      const powered = state.facts.powerMonitor
      const k = state.devices.knob
      const s = Math.max(0, 1 - Math.abs(k - KNOB_TARGET) / 0.14)
      tunerSignal = powered ? s : 0
      audio.setTunerNoise(powered ? (1 - s) * 0.45 : 0)
      const locked = powered && state.devices.tapeIn && s >= 0.86
      if (locked && !lockState) {
        lockState = true
        audio.startBroadcast()
        broadcastT = 0
        broadcastActive = true
        if (!state.facts.broadcastLocked) {
          state.facts.broadcastLocked = true
          save()
        }
      } else if (!locked && lockState) {
        lockState = false
        audio.stopBroadcast()
        broadcastActive = false
        subtitle = null
      }
      if (broadcastActive) {
        broadcastT += dt
        let cur = null
        for (const s2 of SUBS) if (broadcastT >= s2.at) cur = s2.text
        subtitle = cur
        if (broadcastT >= 7.3) {
          broadcastActive = false
          if (!state.facts.broadcastHeard) {
            state.facts.broadcastHeard = true
            save()
          }
        }
      } else if (!lockState) {
        subtitle = null
      }
      push()
    }
    // 检查模式：年报压痕判定 / 照片水面放大判定
    let act = computeInspectAction()
    const actKey = act ? act.type : ''
    if (actKey !== lastActionKey) {
      lastActionKey = actKey
      inspectAction = act
      push(true)
    } else {
      inspectAction = act
    }
    if (inspect.active && inspect.object === props.assembly) {
      const r = props.assembly.rotation
      const back = Math.cos(r.y) < -0.35
      const oblique = Math.abs(r.x - Math.PI / 2) > 0.32 && Math.abs(r.x - Math.PI / 2) < 1.25
      // 侧光辅助：视力辅助放大压痕与抓取宽容区
      const assist = settingsRef.current.assist ? 1.8 : 1
      const scale = (state.facts.indentationFound ? 1.2 : 0.85) * assist
      const backMat = props.coverBottom.material[3]
      if (backMat && Math.abs(backMat.bumpScale - scale) > 0.01) backMat.bumpScale = scale
      if (inspect.powered && back && oblique && !state.facts.indentationFound) {
        state.facts.indentationFound = true
        save()
        handlers.onCaption?.('左下角的折角，好像和别处对不上。')
        push(true)
      }
    } else if (inspect.active && inspect.object === props.photo) {
      const zoomed = inspect.object.position.z < -0.6
      if (zoomed) {
        if (!state.facts.photoZoomed) {
          state.facts.photoZoomed = true
          save()
          if (!hasAllFourFacts(state)) {
            handlers.onCaption?.('水面里映着一点红。可还有些东西没有对上。')
          }
          push(true)
        }
        if (hasAllFourFacts(state) && !state.facts.transitionDone) {
          zoomHold += dt
          if (zoomHold > 0.5) {
            zoomHold = 0
            state.facts.transitionDone = true
            save()
            deps.startReconstruct()
          }
        }
      } else {
        zoomHold = 0
      }
    }
  }

  function dispose() {
    audio.stopBroadcast()
    audio.setTunerNoise(0)
    audio.setHum(false)
  }

  return {
    state,
    update,
    dispose,
    getSnapshot,
    push,
    save,
    saveChain: () => saveChain,
    restore,
    reset,
    setExploring,
    setClip,
    answerOrHangup,
    setTunerOpen,
    setKnob,
    replayBroadcast,
    cycleHint,
    replayCallAudio() { for (const line of LINES) setTimeout(() => audio.voiceMurmur(line.dur, line.pitch), line.at * 1000) },
    runInspectAction,
    onInspectStart,
    clearSave,
    markIntroSeen() {
      if (!state.facts.introSeen) {
        state.facts.introSeen = true
        save()
      }
    },
    markEndingSeen() {
      if (!state.facts.endingSeen) {
        state.facts.endingSeen = true
        save()
      }
    },
  }
}
