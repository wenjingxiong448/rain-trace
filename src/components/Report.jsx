import { useState } from 'react'
import { Check, Circle, Home, Lock, PenLine, Stamp } from 'lucide-react'
import { hasMarks, marks, verdict } from '../game.js'
import { endings } from '../data/ending.js'
import { Stats } from './Notebook.jsx'

export function Report({ game, choose, sign }) {
  const [weather, setWeather] = useState(null)
  const [attach, setAttach] = useState(null)
  const result = verdict(game, weather, weather === 'sun' ? 'none' : attach)
  const unlocked = hasMarks(game)
  const choices = (selected, set, options) => options.map(([value, label, locked]) =>
    <button key={value} className="option" aria-pressed={value === selected} disabled={locked} onClick={() => set(value)}>
      {locked ? <Lock size={16}/> : value === selected ? <Check size={16}/> : <Circle size={16}/>}{label}
    </button>)
  return <div className="puzzle">
    <div className="eyebrow">最终校对　/　印刷联</div>
    <h2>八月十七日，临川</h2>
    <div className="refs">
      <button className="reference" onClick={() => choose('rule')}>复核须知</button>
      <button className="reference" onClick={() => choose('pledge')}>十七户委托书</button>
      <button className="reference" onClick={() => choose('keys')}>借伞牌编例</button>
    </div>
    <h3>展墙正文</h3>
    {choices(weather, setWeather, [
      ['sun','只印原年报：晴，0.0 毫米'],
      ['rain','保留北坡读数，补记东汀降雨，雨量未测'],
    ])}
    {weather === 'rain' && <>
      <h3>随附材料</h3>
      {choices(attach, setAttach, [
        ['none','仅刊正文，原始材料全部封存'],
        ['map','附 D4 地图与遮名附报'],
        ['voice',unlocked ? '附地图、遮名附报与授权口述' : `口述授权 · 借伞牌 ${marks.filter(f => game.flips.includes(f.id)).length}/5`,!unlocked],
      ])}
    </>}
    <div className="verify"><button className="action" onClick={() => sign(result)} disabled={!result}><Stamp size={18}/>签发报告</button></div>
  </div>
}

export function End({ game, revise, home }) {
  const ending = endings[game.ending]
  return <main className="narrative reveal">
    <div className="eyebrow">卷宗归档　/　结局 {game.ending}</div>
    <h1>{ending.name}</h1>
    <div className="prose">{ending.text.map(p => <p key={p}>{p}</p>)}</div>
    <Stats game={game}/>
    <div className="row">
      <button className="action" onClick={revise}><PenLine size={16}/>重拟报告</button>
      <button className="quiet" onClick={home}><Home size={16}/>回到标题</button>
    </div>
  </main>
}
