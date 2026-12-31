import { useState } from 'react'
import { Check, FileText, MapPin } from 'lucide-react'
import { catalog } from '../game.js'

const sites = [
  { name: '北坡旧站', x: 28, y: 16, ids: ['north','year','scope','handover','post','leave','green','stub','roll','letter'],
    notes: [[1,'全天　N1 记录 0.0 毫米'],[16,'23:51　夜班接收十四号附报'],[16,'次日 08:10　白班按交接日抄录']] },
  { name: '公交总站', x: 16, y: 45, ids: ['route','garage','driver','west','receipt'], notes: [[2,'18:47　七路车返场']] },
  { name: '中桥西洞', x: 36, y: 62, ids: ['patrol','frame'], notes: [[3,'18:34　704 号车过西洞']] },
  { name: '二号泵房', x: 48, y: 83, ids: ['log','clock','power','gate'], notes: [[5,'18:20　二号泵手动启动'],[6,'18:31　浮子触铃']] },
  { name: '织厂街', x: 62, y: 50, ids: ['drill','call','old','new','index','return','meal','move','roof','bowl','sign'],
    notes: [[13,'18:08　天台的白盆接到雨水'],[6,'18:14　三宿舍打出电话'],[2,'18:18　方苇关车门']] },
  { name: '第七码头', x: 82, y: 70, ids: ['rule','film','light','pledge','keys'], notes: [[12,'18:07　检修红灯第一次亮起'],[12,'18:09　检修红灯第二次亮起']] },
  { name: '广播电台', x: 75, y: 23, ids: ['radio','tape','splice','library'], notes: [[11,'19:00　《沿江走》播出南浦录音']] },
]

function Chart() {
  return <svg aria-hidden="true" viewBox="0 0 450 245" preserveAspectRatio="none">
    <defs><pattern id="blocks" width="26" height="17" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
      <path fill="#84775e35" d="M1 1h12v13H1zm15 0h8v6h-8zm0 9h6v4h-6z"/>
    </pattern></defs>
    <rect width="450" height="245" fill="url(#blocks)"/>
    <path fill="#8da8a1" d="M-1 160Q115 134 145 215L174 246H-1ZM208 246Q362 182 451 122V246Z"/>
    <path fill="none" stroke="#86a49f" strokeWidth="12" d="M450 7Q275 98 210 152L128 203"/>
    <path fill="none" stroke="#a7967b" strokeWidth="6" d="M0 73Q188 63 229 0M120 0 200 237M51 0 29 155M377 0 335 197M0 142 450 56M147 205 450 128"/>
    <path fill="none" stroke="#f7f1d9" strokeWidth="4" d="M0 73Q188 63 229 0M120 0 200 237M51 0 29 155M377 0 335 197M0 142 450 56M147 205 450 128"/>
    <path fill="none" stroke="#a64a37" strokeDasharray="5 3" strokeWidth="2" d="M71 110 165 153 280 123 373 172"/>
    <text x="58" y="207" fill="#385e5b" fontSize="16">临川江</text>
    <text x="403" y="30" fill="#435346">北↑</text>
  </svg>
}

export default function Atlas({ game, choose }) {
  const [site, pick] = useState(() => sites.find(s => s.ids.includes(game.page)) ?? sites[0])
  const visible = id => catalog[id].ch <= game.ch
  return <>
    <div className="atlas"><Chart/>
      {sites.filter(s => s.ids.some(visible)).map(s =>
        <button key={s.name} style={{ left: `${s.x}%`, top: `${s.y}%` }} aria-pressed={site === s} onClick={() => pick(s)}><MapPin size={13}/>{s.name}</button>)}
    </div>
    {site.notes.filter(([when]) => game.done >= when).map(([,line]) => <div key={line} className="event">{line}</div>)}
    {site.ids.filter(visible).map(id => <button key={id} className="list-button" onClick={() => choose(id)}>
      <span>{catalog[id].title}</span>{game.read.includes(id) ? <Check size={16}/> : <FileText size={16}/>}
    </button>)}
  </>
}
