import { useState } from 'react'
import { Archive, Bookmark, BookOpen, Check, ChevronLeft, ChevronRight, FileText, FlipHorizontal2, Map, Search, Umbrella } from 'lucide-react'
import { catalog, chapters, files, marks } from '../game.js'
import { Tool } from './Atmosphere.jsx'
import Atlas from './Atlas.jsx'
import Dialog from './Dialog.jsx'
import Artifact from './Artifacts.jsx'
import './desk.css'

function Index({ game, selected, choose }) {
  const [map, showMap] = useState(false)
  const [scope, setScope] = useState(chapters[game.ch].files.length ? String(game.ch) : 'all')
  const [query, setQuery] = useState('')
  const unlocked = files.filter(f => f.ch <= game.ch)
  const list = unlocked.filter(f => {
    if (query.trim()) return `${f.title} ${f.time} ${f.author} ${f.body}`.includes(query.trim())
    if (scope === 'pins') return game.bookmarks.includes(f.id)
    return scope === 'all' || scope === String(f.ch)
  })
  return <aside className="file-index">
    <div className="index-title row space"><h2>案卷目录</h2><small>{game.read.length} / {unlocked.length}</small><Tool name="临川地图" icon={Map} onClick={() => showMap(true)}/></div>
    {map && <Dialog title="临川 · 调查地图" close={() => showMap(false)}>
      <Atlas game={game} choose={id => { setScope(String(catalog[id].ch)); setQuery(''); showMap(false); choose(id) }}/>
    </Dialog>}
    <select aria-label="切换案卷" value={query ? 'all' : scope} onChange={e => { setQuery(''); setScope(e.target.value) }}>
      {chapters.slice(0,game.ch + 1).map((c,i) => c.files.length > 0 && <option key={i} value={i}>{c.number} · {c.title}</option>)}
      <option value="all">全部档案</option><option value="pins">书签</option>
    </select>
    <label className="search"><Search size={15}/><input type="search" placeholder="搜索全部档案" value={query} onChange={e => setQuery(e.target.value)}/></label>
    <div className="index-list">
      {list.map(f => <button key={f.id} className="file-link" aria-label={`查阅${f.title}`} aria-current={selected === f.id} onClick={() => choose(f.id)}>
        <span>{f.title}<small>{f.time}</small></span>
        {game.bookmarks.includes(f.id) ? <Bookmark size={15} fill="currentColor"/> : game.read.includes(f.id) ? <Check size={16}/> : <i/>}
      </button>)}
      {!list.length && <p className="sub">没有匹配的档案。</p>}
    </div>
    <div className="mark-row"><Umbrella size={17}/>借伞牌{marks.map(f => <span key={f.id}>{game.flips.includes(f.id) ? f.mark : '·'}</span>)}</div>
  </aside>
}

function Page({ game, update, selected, choose }) {
  const back = game.back
  const file = catalog[selected]
  const pin = game.bookmarks.includes(selected)
  const index = files.indexOf(file)
  function turn() {
    update({ back: !back, flips: game.flips.includes(selected) ? game.flips : [...game.flips, selected] })
  }
  return <section className="reader">
    <article className={`folio ${back ? 'verso' : ''}`} key={String(back)}>
      <div className="row space">
        <span>临川市档案馆　/　{chapters[file.ch].number}</span>
        <Tool name={pin ? '取消书签' : '加入书签'} icon={Bookmark} aria-pressed={pin}
          onClick={() => update({ bookmarks: pin ? game.bookmarks.filter(id => id !== selected) : [...game.bookmarks, selected] })}/>
      </div>
      <h2>{file.title}{back && ' · 背面'}</h2>
      <div className="author row space"><span>{file.author}</span><span>{file.time}</span></div>
      {!back && <Artifact id={file.id}/>}
      <div className="transcript">{back ? file.back : file.body}</div>
      <footer className="row space">
        <span className="stamp">存　查</span><span>LC / 07 — {String(index + 1).padStart(2,'0')}</span>
      </footer>
    </article>
    <div className="row space leaf">
      <Tool name="上一份" icon={ChevronLeft} disabled={index === 0} onClick={() => choose(files[index-1].id)}/>
      {file.back && <button className="row flip" onClick={turn}><FlipHorizontal2 size={17}/>{back ? '返回正面' : '翻看背面'}</button>}
      <Tool name="下一份" icon={ChevronRight} disabled={!(files[index+1]?.ch <= game.ch)} onClick={() => choose(files[index+1].id)}/>
    </div>
  </section>
}

export default function Desk({ game, update, children }) {
  const selected = game.page ?? files[0].id
  const [tab, switchTab] = useState(game.stage === 'report' ? 2 : 1)
  function choose(id) {
    update({ page: id, back: false, read: game.read.includes(id) ? game.read : [...game.read, id] })
    switchTab(1)
  }
  return <main className={`desk tab-${tab}`}>
    <Index game={game} selected={selected} choose={choose}/>
    <Page key={selected} game={game} update={update} selected={selected} choose={choose}/>
    <section className="deduction">{children(choose)}</section>
    <nav className="mobile-tabs">{[Archive,FileText,BookOpen].map((Icon,i) =>
      <button key={i} aria-pressed={tab === i} onClick={() => switchTab(i)}><Icon size={18}/>{['案卷','原件',game.stage === 'report' ? '签发' : '校对'][i]}</button>)}</nav>
  </main>
}
