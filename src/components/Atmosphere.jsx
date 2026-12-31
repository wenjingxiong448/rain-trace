import { useEffect, useState } from 'react'
import { Maximize, Minimize, Volume2, VolumeX } from 'lucide-react'

// Shaped noise only: the river in the distance and rain on a nearby roof.
let context
let master
export function setRain(volume) {
  if (!context && !volume) return
  if (!context) {
    context = new AudioContext()
    master = context.createGain()
    master.gain.value = 0
    master.connect(context.destination)
    for (const [seconds, frequency, pan] of [[7, 430, -.45], [11, 2300, .4]]) {
      const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const noise = context.createBufferSource()
      noise.buffer = buffer
      noise.loop = true
      const filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = frequency
      const stereo = context.createStereoPanner()
      stereo.pan.value = pan
      noise.connect(filter).connect(stereo).connect(master)
      noise.start()
    }
  }
  if (volume) context.resume().catch(() => {})
  master.gain.setTargetAtTime(volume * .0035, context.currentTime, .12)
}

export function Tool({ icon: Icon, name, ...props }) {
  return <button className="tool" aria-label={name} title={name} {...props}><Icon size={20} strokeWidth={1.65} /></button>
}

export function Atmosphere({ volume, toggle }) {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const update = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  return <>
    <Tool icon={volume ? Volume2 : VolumeX} name={volume ? '关闭雨声' : '开启雨声'} onClick={toggle} />
    {document.fullscreenEnabled && <Tool name={full ? '退出全屏' : '全屏'} icon={full ? Minimize : Maximize}
      onClick={() => (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})} />}
  </>
}
