import { ArrowRight, ChevronRight, CornerDownRight, Files, Play, Settings2, Umbrella } from 'lucide-react'
import { chapters, tasks } from '../game.js'

export function Cover({ game, open, start, resume, controls }) {
  return <main className="cover">
    <div className="sound tools">{controls}</div>
    <div className="cover-content">
      <div className="wordmark">
        <h1 className="logo">雨痕簿</h1><span className="seal">临川</span>
        <div className="roman" aria-label="Rain Trace">R A I N　T R A C E</div>
      </div>
      <nav aria-label="主菜单" className="menu">
        <button className="launch" onClick={game ? resume : start}>
          <Play size={20} fill="currentColor" />{game ? '继续调查' : '开始调查'}<ArrowRight size={20}/>
        </button>
        {game && <button onClick={start}><CornerDownRight/>重新开始</button>}
        <button onClick={() => open('save')}><Files/>读取存档</button>
        <button onClick={() => open('gallery')}><Umbrella/>结局回廊</button>
        <button onClick={() => open('settings')}><Settings2/>游戏设置</button>
      </nav>
    </div>
    <div className="coordinates">临川市　·　第七码头 <i/> 2003.08.17</div>
  </main>
}

export function Scene({ game, next }) {
  const ch = chapters[game.ch]
  const result = game.stage === 'result'
  const intro = game.stage === 'intro'
  const task = tasks[game.done - 1]
  const lines = intro ? ch.intro : result ? [task.result] : [ch.outro]
  const title = intro ? ch.title : result ? '校对通过' : '卷末'
  return <main className="narrative reveal">
    <div className="eyebrow">{result ? `校对记录　/　${String(game.done).padStart(2, '0')}` : ch.date}</div>
    <h1>{title}</h1>
    <div className="location">{result ? task.question : ch.place}</div>
    <div className="prose">{lines.map((line,i) => <p key={i}>{line}</p>)}</div>
    <button className="action" onClick={next}>{intro ? !ch.tasks.length ? '起草报告' : game.ch ? '翻开案卷' : '打开档案箱' : result ? '继续' : '下一章'} <ChevronRight size={18}/></button>
  </main>
}
