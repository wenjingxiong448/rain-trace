import { useState } from 'react'
import { ChevronRight, Download, FileClock, Lock, RotateCcw, Save, Upload } from 'lucide-react'
import { chapters, files, rewind, tasks } from '../game.js'
import { endings } from '../data/ending.js'
import { decode, download, duration, readSlot, writeSlot } from '../storage.js'
import { Tool } from './Atmosphere.jsx'

export function Stats({ game }) {
  return <div className="stats">
    <span>调查 {duration(game.seconds)}</span><span>阅卷 {game.read.length}/{files.length}</span>
    <span>校对 {game.done}/{tasks.length}</span><span>批注 {game.hints.reduce((x,y) => x + y, 0)}</span>
  </div>
}

export function Saves({ game, load, collection, confirm }) {
  const [notice, setNotice] = useState('')
  const [slots, refresh] = useState(() => [1,2,3].map(readSlot))
  function save(n) {
    const success = writeSlot(n, game, collection)
    refresh([1,2,3].map(readSlot))
    setNotice(success ? `进度已写入手动存档 ${n}` : '无法写入，请导出存档。')
  }
  function read(data) {
    if (game) confirm('读取后将替换当前自动存档，手动存档不变。', () => load(data))
    else load(data)
  }
  async function importFile(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      if (file.size > 100000) throw new Error()
      read(decode(await file.text()))
    } catch { setNotice('无法读取：存档损坏或版本不兼容。当前进度未改动。') }
  }
  return <>
    {game && <><p className="sub">自动存档　{chapters[game.ch].number} · {chapters[game.ch].title}</p><Stats game={game}/></>}
    {slots.map((slot, i) => <div className="slot" key={i}>
      <b>0{i + 1}</b>
      <div>{slot?.game ? <>{chapters[slot.game.ch].title}<small>{new Date(slot.game.at).toLocaleString('zh-CN')} · {duration(slot.game.seconds)}</small></> : slot?.error ? '无法读取' : '空白存档'}</div>
      <Tool icon={Save} name={`保存到槽位 ${i+1}`} disabled={!game} onClick={() => slot ? confirm(`覆盖手动存档 ${i+1}？`, () => save(i+1)) : save(i+1)}/>
      <Tool icon={FileClock} name={`读取槽位 ${i+1}`} disabled={!slot?.game} onClick={() => read(slot)}/>
    </div>)}
    <div className="row space">
      <button className="quiet" onClick={() => download(game, collection)} disabled={!game}><Download size={16}/>导出当前进度</button>
      <label className="quiet"><Upload size={16}/>导入存档<input className="file-input" type="file" accept=".json,application/json" onChange={importFile}/></label>
    </div>
    <div role="status" className="sub">{notice}</div>
  </>
}

export function Notebook({ game, update, load, confirm }) {
  const [tab, select] = useState('手记')
  return <>
    <div className="tabs">{['手记','已核结论','章节回溯'].map(t => <button key={t} aria-pressed={t === tab} onClick={() => select(t)}>{t}</button>)}</div>
    {tab === '手记' && <><Stats game={game}/><textarea aria-label="调查手记" placeholder="记下时间、地点和你的推测…" maxLength={5000} value={game.notes} onChange={e => update({ notes: e.target.value })}/></>}
    {tab === '已核结论' && (game.done ? tasks.slice(0,game.done).reverse().map(t => <p className="conclusion" key={t.question}><b>{chapters[t.ch].number}　{t.n+1}</b>{t.result}</p>) : <p>暂未完成校对。</p>)}
    {tab === '章节回溯' && chapters.map((c, ch) => <button key={ch} className="list-button" disabled={ch > game.ch}
      onClick={() => confirm(`回到${c.number}开头？本章及后续的调查进度将重置，保留手记、用时和已收藏的结局。`, () => load({ game: rewind(game, ch), collection: [] }))}>
      <span>{c.number}　{ch <= game.ch ? c.title : '未解锁'}</span>{ch <= game.ch ? <RotateCcw size={16}/> : <Lock size={16}/>}
    </button>)}
  </>
}

export function Gallery({ collection }) {
  const [key, setKey] = useState(null)
  if (key) return <><h3>{endings[key].name}</h3><div className="prose">{endings[key].text.map(p => <p key={p}>{p}</p>)}</div><button className="quiet" onClick={() => setKey(null)}>返回回廊</button></>
  return Object.entries(endings).map(([id, end]) => <button key={id} className="list-button" disabled={!collection.includes(id)} onClick={() => setKey(id)}>
    <span>结局 {id}　{collection.includes(id) ? end.name : '未解锁'}</span>{collection.includes(id) ? <ChevronRight size={17}/> : <Lock size={16}/>}
  </button>)
}
