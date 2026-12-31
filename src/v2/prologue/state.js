// 序章进度状态：事实（由实际动作触发、只增不减）、设备状态（可反复操作）、玩家站位。
// 纯逻辑模块，便于单元测试与校验和。
export const SAVE_VERSION = 1

export function fnv1a(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16)
}

export function createInitialState() {
  return {
    version: SAVE_VERSION,
    seq: 0,
    facts: {
      introSeen: false,
      callCompleted: false,
      callKnocks: false,
      powerMonitor: false,
      powerCabinetLamp: false,
      powerFan: false,
      tapeInserted: false,
      broadcastLocked: false,
      broadcastHeard: false,
      reportInspected: false,
      indentationFound: false,
      cornerPeeled: false,
      photoTaken: false,
      photoZoomed: false,
      transitionDone: false,
      endingSeen: false,
    },
    devices: {
      clips: { a: null, b: null }, // 'monitor' | 'lamp' | 'fan' | null
      radioOn: false,
      knob: 0.2,
      lampOn: true,
      tapeIn: false,
      photoOnDesk: false,
    },
    player: { x: 2.15, z: -0.4, yaw: -0.055, pitch: -0.646 },
  }
}

const FACT_KEYS = Object.keys(createInitialState().facts)
const SLOTS = ['monitor', 'lamp', 'fan']

export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (raw.version !== SAVE_VERSION) return null
  if (!raw.facts || typeof raw.facts !== 'object' || !raw.devices || typeof raw.devices !== 'object') return null
  const base = createInitialState()
  const facts = {}
  for (const key of FACT_KEYS) facts[key] = raw.facts[key] === true
  const clipsRaw = raw.devices.clips || {}
  const clip = v => (SLOTS.includes(v) ? v : null)
  const knob = Number(raw.devices.knob)
  const p = raw.player || {}
  const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback)
  return {
    version: SAVE_VERSION,
    seq: Math.max(0, Math.floor(num(raw.seq, 0))),
    facts,
    devices: {
      clips: { a: clip(clipsRaw.a), b: clip(clipsRaw.b) },
      radioOn: raw.devices.radioOn === true,
      knob: Math.min(1, Math.max(0, Number.isFinite(knob) ? knob : base.devices.knob)),
      lampOn: raw.devices.lampOn !== false,
      tapeIn: raw.devices.tapeIn === true,
      photoOnDesk: raw.devices.photoOnDesk === true,
    },
    player: {
      x: Math.min(3.12, Math.max(-3.12, num(p.x, base.player.x))),
      z: Math.min(1.32, Math.max(-1.32, num(p.z, base.player.z))),
      yaw: num(p.yaw, base.player.yaw),
      pitch: Math.min(1.35, Math.max(-1.35, num(p.pitch, base.player.pitch))),
    },
  }
}

export function serializeState(state) {
  const json = JSON.stringify(state)
  return { version: SAVE_VERSION, checksum: fnv1a(json), json }
}

// 反序列化：版本不符、校验和不符或结构损坏一律返回 null（由调用方回退上一份快照）
export function deserializeRecord(record) {
  if (!record || typeof record !== 'object') return null
  if (record.version !== SAVE_VERSION || typeof record.json !== 'string') return null
  if (fnv1a(record.json) !== record.checksum) return null
  try {
    return normalizeState(JSON.parse(record.json))
  } catch {
    return null
  }
}

// 事实是否齐全：来电日期、年报、广播、照片
export function hasAllFourFacts(state) {
  return !!(state.facts.callCompleted && state.facts.reportInspected && state.facts.broadcastHeard && state.facts.photoTaken)
}

// 笔记与提示用：按事实推导当前目标与三级提示（不替玩家判案，只指方向）
export function deriveGuidance(state) {
  const f = state.facts
  const pending = []
  if (!f.callCompleted) pending.push('电话')
  if (!f.reportInspected || !f.indentationFound || !f.photoTaken) pending.push('年报')
  if (!f.broadcastHeard) pending.push('广播')
  if (f.photoTaken && !f.transitionDone) pending.push('照片水面')
  const notes = []
  if (f.callCompleted) notes.push({ kind: 'fact', key: 'call', text: '来电：她问十九年前八月十七号，那天到底有没有下雨。' })
  if (f.reportInspected) notes.push({ kind: 'fact', key: 'report', text: '年报：N1 北坡，2003 年 8 月 17 日，晴，0.0 毫米，观测员沈唯。' })
  if (f.broadcastHeard) notes.push({ kind: 'fact', key: 'broadcast', text: '广播：《沿江走》说去听七码头的雨，有汽笛、雨声和一声轻咳。' })
  if (f.photoTaken) notes.push({ kind: 'fact', key: 'photo', text: '照片：积水里的女孩，身后模糊的公交车，水面映着红尾灯。' })
  if (f.callCompleted && f.reportInspected && f.broadcastHeard && !f.transitionDone) {
    notes.push({ kind: 'guess', key: 'doubt', text: '北坡的零、广播里的雨、照片里的水——说的是一件事吗？' })
  }
  return { pending, notes }
}

const HINTS = {
  call: [
    '桌上的电话好像还在等一个接听的人。',
    '走近电话，按 E 拿起听筒；听完再放回。',
    '站在电话前（桌前右侧），准星对准电话，按 E 拿起听筒，听完三句话后按 E 放回。',
  ],
  power: [
    '收音机的线沿着墙脚一直走到门边。',
    '门边值班台上有一块旧分配板，上面有两个可移动的接片。',
    '打开分配板，把接片分别接到「监听」和「柜灯」；排风可接可不接。',
  ],
  tape: [
    '抽屉最里面好像压着一盒旧磁带，试播器就在收音机旁边。',
    '抽屉拉开后拿起磁带，装入桌边试播器；再打开收音机旁的调谐面板。',
    '先确保分配板「监听」回路通电，把磁带装入试播器，打开调谐面板转动旋钮到红缺口处。',
  ],
  report: [
    '台灯下的年报背面，似乎有被压过的痕迹。',
    '把它拿起来翻到背面，让纸面斜对着灯，压痕才会显出来。',
    '拿起年报，横向拖到背面，再上下拖动使纸面斜对灯光，直到提示出现「折角」；然后拨开折角、抽出照片。',
  ],
  photo: [
    '照片里的水面，好像映着一点红。',
    '放大照片的水面部分，先亮起来的是倒影里的红尾灯。',
    '拿着照片（或在桌上对准照片）滚轮放大水面；集齐来电、年报、广播后再看一次，就能看清那晚的街。',
  ],
}

// 按当前进度给出当前最主要目标的三级提示
export function deriveHint(state, level) {
  const f = state.facts
  const l = Math.min(2, Math.max(0, level))
  if (!f.callCompleted) return { topic: 'call', level: l, text: HINTS.call[l] }
  if (!f.photoTaken) {
    if (!f.indentationFound) return { topic: 'report', level: l, text: HINTS.report[l] }
    return { topic: 'report', level: l, text: HINTS.report[l] }
  }
  if (!f.broadcastHeard) {
    if (!state.devices.tapeIn) return { topic: 'tape', level: l, text: HINTS.tape[l] }
    return { topic: 'tape', level: l, text: HINTS.tape[l] }
  }
  if (!f.transitionDone) return { topic: 'photo', level: l, text: HINTS.photo[l] }
  return { topic: 'done', level: 0, text: '这一夜能核对的，你都看过了。' }
}
