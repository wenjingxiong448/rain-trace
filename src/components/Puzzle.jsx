import { useState } from 'react'
import { Check, Circle, FileSearch, Lightbulb, Stamp, Undo2 } from 'lucide-react'
import { catalog, chapters, kinds, ready, solve, tasks } from '../game.js'
import Plot from './Plot.jsx'
import './puzzle.css'

function Evidence({ id, game, choose }) {
  return <button className="reference" onClick={() => choose(id)} title={`查阅${catalog[id].title}`}>
    {game.read.includes(id) ? <Check size={14}/> : <FileSearch size={14}/>}{catalog[id].title}
  </button>
}

export default function Puzzle({ game, update, choose }) {
  const t = tasks[game.done]
  const { kind } = t
  const value = game.draft ?? { map: [0,0], pair: [], order: [], time: '' }[kind] ?? null
  const [feedback, say] = useState('')
  const level = game.hints[game.done]
  const canCheck = ready(game, t)
  const complete = { pair: value?.length === 2, order: value?.length === t.options?.length,
    choice: value !== null, cell: !!value, map: true, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(value) }[kind]

  function change(v) { say(''); update({ draft: v }) }
  function select(key) {
    if (kind === 'choice') return change(key)
    if (value.includes(key)) return change(value.filter(x => x !== key))
    if (kind === 'pair' && value.length === 2) return change([value[1],key])
    change([...value,key])
  }
  function check() {
    if (!canCheck) return say('尚缺原件。请先核阅有关材料。')
    const next = solve(game, value)
    if (next.done === game.done) say(t.wrong)
    update(next)
  }
  function hint() {
    const hints = game.hints.slice()
    hints[game.done]++
    update({ hints })
  }

  return <div className="puzzle">
    <div className="row space"><span className="eyebrow">{kinds[kind]}</span><small>本卷 {t.n+1} / {chapters[t.ch].tasks.length}</small></div>
    <h2>{t.question}</h2>
    {t.needs && <div className="refs">{t.needs.map(id => <Evidence key={id} {...{ id, game, choose }}/>)}</div>}
    {kind === 'pair' && t.candidates.map(id => {
      const seen = game.read.includes(id)
      return <div key={id} className="pair row">
        <button className="option" aria-pressed={value.includes(id)} onClick={() => seen ? select(id) : choose(id)}>
          {!seen ? <FileSearch size={17}/> : value.includes(id) ? <Check size={17}/> : <Circle size={15}/>}
          {catalog[id].title}
        </button>
        <button className="read" onClick={() => choose(id)} aria-label={`重看${catalog[id].title}`}>{seen ? '重看' : '查阅'}</button>
      </div>
    })}
    {kind === 'time' && <div className="time-value"><input inputMode="numeric" aria-label="标准时" placeholder="00:00" value={value}
      onChange={e => {
        const digits = e.target.value.replace(/\D/g,'').slice(0,4)
        change(digits.length > 2 ? `${digits.slice(0,2)}:${digits.slice(2)}` : digits)
      }}/></div>}
    {t.options?.map((label, i) => {
      const active = kind === 'order' ? value.includes(i) : value === i
      return <button key={i} className="option" aria-pressed={active} onClick={() => select(i)}>
        {kind === 'order' && active ? <b>{value.indexOf(i)+1}</b> : active ? <Check size={16}/> : <Circle size={15}/>}
        {label}
      </button>
    })}
    {kind === 'order' && <button className="reset row" disabled={!value.length} onClick={() => change([])}><Undo2 size={15}/>清空顺序</button>}
    {['cell','map'].includes(kind) && <Plot overlay={kind === 'map'} value={value} change={change}/>}
    <div role="status" className="feedback">{feedback}</div>
    <div className="row space verify">
      <button className="action" disabled={!complete || (kind !== 'pair' && !canCheck)} onClick={check}><Stamp size={18}/>提交校对</button>
      <button className="quiet" onClick={hint} disabled={level === 3}><Lightbulb size={16}/>批注 {level}/3</button>
    </div>
    {!canCheck && kind !== 'pair' && <div className="sub">有未阅的相关原件</div>}
    {!!level && <div className="hints">{t.hints.slice(0,level).map((hint, i) => <p key={i}>{i+1}. {hint}</p>)}</div>}
  </div>
}
