import { useEffect, useState } from 'react'
import { BookOpen, House, Save, Settings2 } from 'lucide-react'
import River from './components/River.jsx'
import { Atmosphere, setRain, Tool } from './components/Atmosphere.jsx'
import { Cover, Scene } from './components/Scenes.jsx'
import Dialog from './components/Dialog.jsx'
import Desk from './components/Desk.jsx'
import Puzzle from './components/Puzzle.jsx'
import { End, Report } from './components/Report.jsx'
import { Gallery, Notebook, Saves } from './components/Notebook.jsx'
import { advance, chapters, fresh } from './game.js'
import { readSlot, writeSlot } from './storage.js'

const panels = { save: '存档管理', gallery: '结局回廊', settings: '游戏设置', book: '调查笔记' }

function initialMotion() {
  try {
    const value = localStorage.getItem('rain-trace:motion')
    if (value !== null) return value === 'on'
  } catch { /* system preference still works */ }
  return !matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function App() {
  const [initial] = useState(() => readSlot('auto'))
  const [game, setGame] = useState(initial?.game ?? null)
  const [collection, collect] = useState(initial?.collection ?? [])
  const [playing, play] = useState(false)
  const [error, setError] = useState(!!initial?.error)
  const [panel, open] = useState(null)
  const [ask, setAsk] = useState(null)
  const [motion, setMotion] = useState(initialMotion)
  const [volume, changeVolume] = useState(0)
  const [run, reset] = useState(0)
  const stage = game?.stage
  const active = playing && !panel && !ask && stage !== 'ending'

  useEffect(() => {
    if (playing && game) setError(!writeSlot('auto', game, collection))
  }, [playing, game, collection])

  useEffect(() => {
    if (!active) return
    const tick = setInterval(() => {
      if (!document.hidden) setGame(s => ({ ...s, seconds: s.seconds + 1 }))
    }, 1000)
    return () => clearInterval(tick)
  }, [active, run])

  useEffect(() => { window.scrollTo(0,0) }, [stage, playing, run])
  useEffect(() => {
    const sync = () => setRain(document.hidden ? 0 : volume)
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [volume])

  function update(changes) { setGame(s => ({ ...s, ...changes })) }
  function sound(n) { setRain(n); changeVolume(n) }
  function confirm(message, action) { setAsk({ message, action }) }
  function sign(ending) {
    confirm('将这份校样交付印刷？原始材料仍保留在案卷中。', () => {
      collect(current => [...new Set([...current, ending])])
      update({ stage: 'ending', ending })
    })
  }
  function load(data) {
    setGame(data.game)
    collect(current => [...new Set([...current, ...data.collection])])
    reset(n => n + 1)
    open(null)
    play(true)
  }
  function start() {
    const begin = () => load({ game: fresh(), collection: [] })
    if (game || error) confirm('重新调查将替换当前自动存档。手动存档和结局回廊会保留。', begin)
    else begin()
  }
  const controls = <Atmosphere volume={volume} toggle={() => sound(volume ? 0 : 36)} />
  const ch = game && chapters[game.ch]
  const shelf = { game, collection, confirm, load }
  return <div className={`game ${motion ? '' : 'still'} ${playing ? 'playing' : ''}`}>
    <River motion={motion}/>
    {!playing ? <Cover game={game} open={open} resume={() => play(true)} start={start} controls={controls}/> : <>
      <header className="game-head">
        <button className="mini-logo" onClick={() => play(false)} aria-label="雨痕簿主菜单">雨痕簿</button>
        <span className="chapter-label">{ch.number}<span> · {ch.title}</span></span>
        <nav className="tools" aria-label="调查工具">
          <Tool name="调查笔记" icon={BookOpen} onClick={() => open('book')}/>
          <Tool name="存档管理" icon={Save} onClick={() => open('save')}/>
          {controls}
          <Tool name="游戏设置" icon={Settings2} onClick={() => open('settings')}/>
          <Tool name="返回标题" icon={House} onClick={() => play(false)}/>
        </nav>
      </header>
      {['intro','result','outro'].includes(stage) && <Scene key={stage} game={game} next={() => setGame(advance)}/>}
      {(stage === 'desk' || stage === 'report') && <Desk key={run} game={game} update={update}>
        {choose => stage === 'report' ? <Report game={game} choose={choose} sign={sign} update={update}/> : <Puzzle game={game} update={update} choose={choose}/>}
      </Desk>}
      {stage === 'ending' && <End game={game} revise={() => update({ stage: 'report', ending: null })} home={() => play(false)}/>}
    </>}
    {error && <div role="alert" className="warning">本机存档异常，请导出进度备份。</div>}
    {panel && <Dialog title={panels[panel]} close={() => open(null)}>
      {panel === 'book' && <Notebook {...shelf} update={update}/>}
      {panel === 'save' && <Saves {...shelf}/>}
      {panel === 'gallery' && <Gallery collection={collection}/>}
      {panel === 'settings' && <>
        <label className="setting">雨声　{volume}%<input type="range" min="0" max="100" value={volume} onChange={e => sound(Number(e.target.value))}/></label>
        <label className="setting">动态雨景<input type="checkbox" checked={motion} onChange={e => {
          setMotion(e.target.checked)
          try { localStorage.setItem('rain-trace:motion', e.target.checked ? 'on' : 'off') } catch { /* session only */ }
        }}/></label>
      </>}
    </Dialog>}
    {ask && <Dialog title="确认操作" close={() => setAsk(null)}>
      <p>{ask.message}</p><div className="row space"><button className="quiet" onClick={() => setAsk(null)}>取消</button>
        <button className="action" onClick={() => { setAsk(null); ask.action() }}>确认</button></div>
    </Dialog>}
  </div>
}
