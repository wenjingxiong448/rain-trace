import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Play, Square } from 'lucide-react'
import { Tool } from './Atmosphere.jsx'
import './artifacts.css'

// A four-second foley loop: rain, a ferry horn and two bursts of breath.
function makeTape(context) {
  const hz = context.sampleRate
  const buffer = context.createBuffer(1, hz * 4, hz)
  const data = buffer.getChannelData(0)
  let wash = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / hz
    wash = .78 * wash + .22 * (Math.random() * 2 - 1)
    const horn = Math.max(0, Math.min(1, (t - .75) * 8, (1.65 - t) * 3))
    const breath = Math.exp(-(((t - 3.15) * 14) ** 2)) + .65 * Math.exp(-(((t - 3.42) * 17) ** 2))
    data[i] = wash * (.17 + breath * .8) + horn * (.11 * Math.sin(2*Math.PI*139*t) + .06 * Math.sin(2*Math.PI*281*t))
  }
  const source = context.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.connect(context.destination)
  return source
}

function Tape() {
  const audio = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => () => { audio.current?.close() }, [])
  useEffect(() => {
    if (!playing) return
    const ctx = audio.current
    const timer = setInterval(() => {
      setElapsed(Math.min(12, ctx.currentTime))
      if (ctx.currentTime >= 12 || document.hidden) {
        ctx.close()
        audio.current = null
        setPlaying(false)
      }
    }, 60)
    return () => clearInterval(timer)
  }, [playing])
  function toggle() {
    if (playing) {
      audio.current.close()
      audio.current = null
    } else {
      const ctx = new AudioContext()
      audio.current = ctx
      const source = makeTape(ctx)
      source.start(0, 0, 12)
      setElapsed(0)
    }
    setPlaying(!playing)
  }
  return <div className="tape row">
    <Tool name={playing ? '停止试听' : '试听播出带'} icon={playing ? Square : Play} onClick={toggle}/>
    <div className="wave" aria-hidden="true">
      {Array.from({ length: 96 }, (_, i) => {
        const t = (i % 32) / 8
        const height = 4 + Math.abs(Math.sin(t*13))*6 + (t > .75 && t < 1.65 ? 16 : t === 3.125 || t === 3.375 ? 23 : 0)
        return <i key={i} style={{ height, backgroundColor: i < elapsed*8 ? '#ffbc81' : '#a7beb1' }}/>
      })}
    </div>
    <span>{elapsed.toFixed(1)} s</span>
  </div>
}

function Negative() {
  const [frame, select] = useState(27)
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current.getContext('2d')
    const box = (x,y,w,h,color) => {
      c.fillStyle = color
      c.fillRect(x,y,w,h)
    }
    let seed = frame
    const rand = n => Math.floor((seed = seed*16807 % 2147483647) / 2147483647 * n)
    box(0,0,240,74,'#afb9af')
    for (let x = 0; x < 240; x++) box(x,26 + Math.round(Math.sin(x*.07)*6) + rand(3),1,40,'#8d9b93')
    for (let x = 0; x < 240; x += 13) box(x,32 + rand(13),12,24,'#637975')
    box(188,17,9,42,'#444c48')
    box(186,12,13,7,'#223435')
    box(191,4,2,9,'#253739')
    if (frame !== 28) {
      box(189,13,7,5,'#ff7146')
      box(182,8,20,14,'#fe613642')
      box(191,14,3,3,'#ffe8ac')
    }
    box(0,45,151,29,'#203335')
    box(0,45,151,3,'#516261')
    for (let x = 5; x < 151; x += 16) box(x,54,9,10,rand(3) ? '#465e5c' : '#c2c3af')
    box(46,9,1,38,'#172a2b')
    box(37,12,20,1,'#172a2b')
    box(40,17,14,1,'#172a2b')
    box(9,25,16,23,'#354949')
    box(4,11,26,15,'#304341')
    box(6,9,22,2,'#223431')
    for (let x = 58; x < 146; x += 15) {
      box(x,40,12,2,'#f3eedb')
      box(x+2,42,8,3,'#d0d0be')
    }
    if (frame !== 27) {
      for (let i = 0; i < (frame === 28 ? 320 : 740); i++) box(rand(240),rand(74),1,2+rand(16),'#ecfff958')
      if (frame === 29) for (let x = 2; x < 151; x++) box(x,45,1,5+rand(15),'#edf5ebb5')
    }
    for (let i = 0; i < 1500; i++) box(rand(240),rand(74),1,1,'#00152022')
  }, [frame])
  return <div className="film">
    <canvas ref={ref} width={240} height={74} aria-label={`底片 ${frame}`}/>
    <div className="row space"><Tool name="上一张底片" icon={ChevronLeft} disabled={frame === 27} onClick={() => select(frame-1)}/>
      <span>F　{frame}　/　35 mm</span><Tool name="下一张底片" icon={ChevronRight} disabled={frame === 29} onClick={() => select(frame+1)}/></div>
  </div>
}

export default function Artifact({ id }) {
  if (id === 'tape') return <Tape/>
  if (id === 'film') return <Negative/>
  return null
}
