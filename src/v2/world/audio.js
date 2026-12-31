// 程序化音效：雨声、雷声、收音机与电话轻响，全部由 Web Audio 合成，零素材依赖。
export class SoundScape {
  constructor(volume) {
    this.volume = volume
    this.ctx = null
  }

  ensure() {
    if (this.ctx) return
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = this.ctx = new Ctx()
    // 双增益结构：master 只受用户音量控制，suspender 只受暂停控制——
    // 暂停中改音量不会让声音漏出来。
    this.master = ctx.createGain()
    this.master.gain.value = this.volume
    this.suspender = ctx.createGain()
    this.suspender.gain.value = 1
    this.master.connect(this.suspender)
    this.suspender.connect(ctx.destination)
    this.noise = this.makeNoise(2.5)
  }

  // 轻微褐化的白噪声，听感更接近雨声。
  makeNoise(seconds) {
    const ctx = this.ctx
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1
      last = (last + 0.04 * white) / 1.04
      data[i] = last * 3.2
    }
    return buffer
  }

  loopChain(filterType, freq, q) {
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = filterType
    filter.frequency.value = freq
    filter.Q.value = q
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start()
    return gain
  }

  async start() {
    this.ensure()
    if (!this.ctx) return
    if (this.ctx.state === 'suspended') {
      try { await this.ctx.resume() } catch { /* 浏览器手势策略限制时静默 */ }
    }
    if (!this.rainGain) {
      this.rainGain = this.loopChain('bandpass', 900, 0.6)
      this.setChainLevel(this.rainGain, 0.5, 1.5)
    }
  }

  setChainLevel(gain, value, seconds = 0.3) {
    if (!gain) return
    const now = this.ctx.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(value, now + seconds)
  }

  setVolume(volume) {
    this.volume = volume
    if (this.master) this.setChainLevel(this.master, volume, 0.15)
  }

  // 暂停时关闭静音门（淡出），恢复后淡入；与音量互不影响。
  setSuspended(paused) {
    if (!this.suspender) return
    this.setChainLevel(this.suspender, paused ? 0 : 1, 0.18)
  }

  // 当前实际输出增益（供测试与调试核验暂停静音）
  getOutputGain() {
    if (!this.suspender || !this.master) return 0
    return this.suspender.gain.value * this.master.gain.value
  }

  setRadio(on) {
    if (on && !this.radioGain) this.radioGain = this.loopChain('bandpass', 1600, 1.8)
    this.setChainLevel(this.radioGain, on ? 0.3 : 0, 0.4)
  }

  thunder() {
    if (!this.ctx) return
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 130
    const gain = ctx.createGain()
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(Math.max(this.volume * 0.9, 0.001), now + 0.09)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start(now)
    src.stop(now + 2.5)
  }

  // 电话挂断后的三声轻响（序章惊悚事件的声音母题）。
  beeps(count = 3, freq = 620) {
    if (!this.ctx) return
    const ctx = this.ctx
    for (let i = 0; i < count; i++) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const at = ctx.currentTime + i * 0.34
      osc.frequency.value = freq
      osc.type = 'sine'
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(Math.max(this.volume * 0.35, 0.001), at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16)
      osc.connect(gain)
      gain.connect(this.master)
      osc.start(at)
      osc.stop(at + 0.2)
    }
  }

  // 老式电话铃：双金属音 + 机械颤音
  bell(duration = 1.1) {
    if (!this.ctx) return
    const ctx = this.ctx
    const now = ctx.currentTime
    const out = ctx.createGain()
    out.gain.setValueAtTime(0.0001, now)
    out.gain.exponentialRampToValueAtTime(Math.max(this.volume * 0.45, 0.001), now + 0.03)
    out.gain.setValueAtTime(Math.max(this.volume * 0.45, 0.001), now + duration - 0.12)
    out.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    out.connect(this.master)
    // 机械颤音：18Hz 低频调制
    const trem = ctx.createGain()
    trem.gain.value = 0.55
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    lfo.frequency.value = 18
    lfoGain.gain.value = 0.45
    lfo.connect(lfoGain)
    lfoGain.connect(trem.gain)
    trem.connect(out)
    for (const freq of [640, 912]) {
      const osc = ctx.createOscillator()
      osc.type = 'square'
      osc.frequency.value = freq
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = freq * 1.4
      filter.Q.value = 4
      osc.connect(filter)
      filter.connect(trem)
      osc.start(now)
      osc.stop(now + duration)
    }
    lfo.start(now)
    lfo.stop(now + duration)
  }

  // ---------- #003B 序章音效 ----------
  // 临时配音：经电话/收音机带通滤波的含混人声（待真人录制）
  voiceMurmur(duration = 2.6, pitch = 1, { radio = false } = {}) {
    if (!this.ctx) return
    const ctx = this.ctx
    const now = ctx.currentTime
    const level = Math.max(this.volume * (radio ? 0.5 : 0.42), 0.001)
    const out = ctx.createGain()
    out.gain.setValueAtTime(0.0001, now)
    out.gain.linearRampToValueAtTime(level, now + 0.06)
    out.gain.setValueAtTime(level, now + Math.max(0.1, duration - 0.12))
    out.gain.linearRampToValueAtTime(0.0001, now + duration)
    const syll = ctx.createGain()
    syll.gain.value = 0.55
    const lfo = ctx.createOscillator()
    lfo.type = 'square'
    lfo.frequency.value = 4.4 + Math.random() * 0.8
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 0.4
    lfo.connect(lfoGain)
    lfoGain.connect(syll.gain)
    for (const [type, freq] of [['sawtooth', 118 * pitch], ['triangle', 59 * pitch]]) {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.setValueAtTime(freq, now)
      osc.frequency.linearRampToValueAtTime(freq * 0.92, now + duration)
      osc.connect(syll)
      osc.start(now)
      osc.stop(now + duration + 0.05)
    }
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = radio ? 1100 : 1500
    bp.Q.value = radio ? 0.9 : 1.4
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 320
    syll.connect(bp)
    bp.connect(hp)
    hp.connect(out)
    out.connect(this.master)
    lfo.start(now)
    lfo.stop(now + duration)
  }

  // 机械轻叩（非电子提示音）
  knock() {
    if (!this.ctx) return
    const ctx = this.ctx
    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 260
    const g = ctx.createGain()
    g.gain.setValueAtTime(Math.max(this.volume * 0.8, 0.001), now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09)
    src.connect(lp)
    lp.connect(g)
    g.connect(this.master)
    src.start(now)
    src.stop(now + 0.1)
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(190, now)
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.08)
    const og = ctx.createGain()
    og.gain.setValueAtTime(Math.max(this.volume * 0.5, 0.001), now)
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.08)
    osc.connect(og)
    og.connect(this.master)
    osc.start(now)
    osc.stop(now + 0.09)
  }

  // 雨声空一拍：瞬间压低再回升
  rainGap() {
    if (!this.ctx || !this.rainGain) return
    const now = this.ctx.currentTime
    const g = this.rainGain.gain
    g.cancelScheduledValues(now)
    g.setValueAtTime(g.value, now)
    g.linearRampToValueAtTime(0.02, now + 0.16)
    g.linearRampToValueAtTime(0.5, now + 0.62)
  }

  // 监听回路底噪
  setHum(on) {
    if (!this.ctx) return
    if (on && !this.humGain) {
      const ctx = this.ctx
      this.humGain = ctx.createGain()
      this.humGain.gain.value = 0
      this.humGain.connect(this.master)
      for (const [f, v] of [[50, 0.5], [100, 0.25], [150, 0.12]]) {
        const osc = ctx.createOscillator()
        osc.frequency.value = f
        const g = ctx.createGain()
        g.gain.value = v
        osc.connect(g)
        g.connect(this.humGain)
        osc.start()
      }
    }
    if (this.humGain) this.setChainLevel(this.humGain, on ? 0.05 : 0, 0.2)
  }

  // 调谐噪声（连续 0..1）
  setTunerNoise(level) {
    if (!this.ctx) return
    if (!this.tunerGain) this.tunerGain = this.loopChain('bandpass', 1400, 0.7)
    const now = this.ctx.currentTime
    this.tunerGain.gain.cancelScheduledValues(now)
    this.tunerGain.gain.setValueAtTime(this.tunerGain.gain.value, now)
    this.tunerGain.gain.linearRampToValueAtTime(Math.max(0, Math.min(0.5, level)), now + 0.12)
  }

  // 广播《沿江走》脚本（临时配音）：0.3s 台词、3.6s 汽笛、4.8s 雨声、6.4s 轻咳，约 7.2 秒
  startBroadcast() {
    this.stopBroadcast()
    if (!this.ctx) return
    const ctx = this.ctx
    const t0 = ctx.currentTime + 0.05
    this.voiceMurmur(2.7, 1.02, { radio: true })
    const hornGain = ctx.createGain()
    hornGain.gain.setValueAtTime(0.0001, t0 + 3.6)
    hornGain.gain.exponentialRampToValueAtTime(Math.max(this.volume * 0.4, 0.001), t0 + 3.95)
    hornGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.55)
    const hornLp = ctx.createBiquadFilter()
    hornLp.type = 'lowpass'
    hornLp.frequency.value = 620
    hornGain.connect(hornLp)
    hornLp.connect(this.master)
    const nodes = []
    for (const f of [196, 294]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.connect(hornGain)
      o.start(t0 + 3.6)
      o.stop(t0 + 4.6)
      nodes.push(o)
    }
    const rs = ctx.createBufferSource()
    rs.buffer = this.noise
    rs.loop = true
    const rb = ctx.createBiquadFilter()
    rb.type = 'bandpass'
    rb.frequency.value = 1000
    rb.Q.value = 0.6
    const rg = ctx.createGain()
    rg.gain.setValueAtTime(0.0001, t0 + 4.8)
    rg.gain.linearRampToValueAtTime(Math.max(this.volume * 0.42, 0.001), t0 + 5.1)
    rg.gain.setValueAtTime(Math.max(this.volume * 0.42, 0.001), t0 + 6.0)
    rg.gain.linearRampToValueAtTime(0.0001, t0 + 6.5)
    rs.connect(rb)
    rb.connect(rg)
    rg.connect(this.master)
    rs.start(t0 + 4.8)
    rs.stop(t0 + 6.6)
    nodes.push(rs)
    const cs = ctx.createBufferSource()
    cs.buffer = this.noise
    const cb = ctx.createBiquadFilter()
    cb.type = 'bandpass'
    cb.frequency.value = 420
    cb.Q.value = 1.6
    const cg = ctx.createGain()
    cg.gain.setValueAtTime(0.0001, t0 + 6.4)
    cg.gain.exponentialRampToValueAtTime(Math.max(this.volume * 0.22, 0.001), t0 + 6.46)
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 6.62)
    cs.connect(cb)
    cb.connect(cg)
    cg.connect(this.master)
    cs.start(t0 + 6.4)
    cs.stop(t0 + 6.7)
    nodes.push(cs)
    this.broadcastNodes = nodes
  }

  stopBroadcast() {
    if (!this.ctx) return
    for (const n of this.broadcastNodes || []) {
      try { n.stop() } catch { /* 已结束 */ }
    }
    this.broadcastNodes = []
  }

  // 远处一声下车铃
  tramBell() {
    if (!this.ctx) return
    const ctx = this.ctx
    for (const at of [0, 0.16]) {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.value = 880
      const g = ctx.createGain()
      const t = ctx.currentTime + at
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(Math.max(this.volume * 0.2, 0.001), t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
      o.connect(g)
      g.connect(this.master)
      o.start(t)
      o.stop(t + 0.75)
    }
  }

  // 开发/验收用：把最终输出接到 MediaStream（供录制音频核验）
  createAudioTap() {
    if (!this.ctx || !this.suspender) return null
    if (!this.tapNode) {
      this.tapNode = this.ctx.createMediaStreamDestination()
      this.suspender.connect(this.tapNode)
    }
    return this.tapNode.stream
  }

  dispose() {
    if (this.ctx) {
      try { this.ctx.close() } catch { /* 已关闭时可忽略 */ }
      this.ctx = null
    }
  }
}
