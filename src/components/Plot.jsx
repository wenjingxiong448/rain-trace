import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react'
import { Tool } from './Atmosphere.jsx'

const landmarks = [[2,2,'塔'],[1,3,'井'],[4,4,'港']]
const moves = [[1,0,'向东',ArrowRight],[-1,0,'向西',ArrowLeft],[0,-1,'向北',ArrowUp],[0,1,'向南',ArrowDown]]
const coordinates = Array.from({ length: 36 }, (_, i) => [i % 6, Math.floor(i / 6)])
const letters = ' ABCDE'

export default function Plot({ overlay, value, change }) {
  const [dx,dy] = overlay ? value : [1,1]
  return <div className="plot">
    <div className="grid" aria-label="东汀地形图">
      {coordinates.map(([x,y]) => {
        const cell = letters[x] + y
        if (!x || !y) return <span key={cell}>{!x ? y || '北↑' : letters[x]}</span>
        const fixed = landmarks.find(([u,v]) => u+1 === x && v+1 === y)
        const old = landmarks.find(([u,v]) => u+dx === x && v+dy === y)
        const content = <>{fixed && <b>{fixed[2]}</b>}{overlay && old && <i>{old[2]}</i>}</>
        if (overlay) return <div key={cell}>{content}</div>
        return <button key={cell} aria-label={cell} aria-pressed={value === cell} onClick={() => change(cell)}>{content}</button>
      })}
    </div>
    {overlay && <><div className="row legend"><b>新图</b><i>旧图</i>　东 {dx}　南 {dy}</div>
      <div className="row arrows">{moves.map(([x,y,label,Icon]) => <Tool key={label} icon={Icon} name={label}
        disabled={Math.abs(dx + x) > 2 || Math.abs(dy + y) > 2} onClick={() => change([dx + x, dy + y])}/>)}
        <Tool name="复位" icon={RotateCcw} onClick={() => change([0,0])}/></div></>}
    {!overlay && <div className="sub">新图 E-09　/　{value || '待定位'}</div>}
  </div>
}
