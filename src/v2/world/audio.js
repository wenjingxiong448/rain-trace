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

  dispose() {
    if (this.ctx) {
      try { this.ctx.close() } catch { /* 已关闭时可忽略 */ }
      this.ctx = null
    }
  }
}
