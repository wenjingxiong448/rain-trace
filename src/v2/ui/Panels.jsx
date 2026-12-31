import { useRef } from 'react'

const CLIP_NAME = { a: '接片甲', b: '接片乙' }
const SLOTS = [
  { id: 'monitor', label: '监听', desc: '给收音机与试播器供电' },
  { id: 'lamp', label: '柜灯', desc: '照亮档案柜与复听标记' },
  { id: 'fan', label: '排风', desc: '带动墙上的旧排风扇' },
]

// 低压设备分配板：两枚接片，三路去向；点选接片再点回路放置，点已放接片拔回，可逆无惩罚。
export function BoardPanel({ snap, onPlace, onClose }) {
  const clips = snap?.devices?.clips || { a: null, b: null }
  const selected = useRef(null)
  const slotOf = id => (clips.a === id ? 'a' : clips.b === id ? 'b' : null)
  return (
    <div className="v2-modal v2-board-panel" role="dialog" aria-label="低压设备分配板">
      <h3>低压设备分配板</h3>
      <p className="v2-modal-sub">把两枚接片接到需要的回路。接错了没有关系，随时可以拔下来重接。</p>
      <div className="v2-board-slots">
        {SLOTS.map(slot => {
          const holder = slotOf(slot.id)
          const powered = !!holder
          return (
            <div key={slot.id} className={`v2-board-slot ${powered ? 'is-on' : ''}`}>
              <div className="v2-board-slot-head">
                <span className="v2-board-led" />
                <strong>{slot.label}</strong>
                <span className="v2-board-state">{powered ? '通电' : '断电'}</span>
              </div>
              <p className="v2-board-desc">{slot.desc}</p>
              <div className="v2-board-terminal">
                {holder ? (
                  <button type="button" className="v2-clip is-plugged" onClick={() => onPlace(holder, null)}>
                    {CLIP_NAME[holder]} · 拔下
                  </button>
                ) : (
                  <button
                    type="button"
                    className="v2-board-plug"
                    onClick={() => {
                      const pick = selected.current || ['a', 'b'].find(id => !clips[id])
                      if (pick) {
                        onPlace(pick, slot.id)
                        selected.current = null
                      }
                    }}
                  >
                    插入接片
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div className="v2-board-tray">
        <span className="v2-tray-label">接片托盘：</span>
        {['a', 'b'].map(id => {
          const placed = clips[id]
          return (
            <button
              key={id}
              type="button"
              className={`v2-clip ${placed ? 'is-out' : ''}`}
              onClick={() => {
                if (placed) onPlace(id, null)
                else selected.current = selected.current === id ? null : id
              }}
              onPointerDown={() => { if (!placed) selected.current = id }}
            >
              {CLIP_NAME[id]}{placed ? `（在「${SLOTS.find(s => s.id === placed)?.label}」）` : ' · 选中后点回路插入'}
            </button>
          )
        })}
      </div>
      <p className="v2-modal-hint">提示：先点托盘里的接片，再点某一路的「插入接片」；也可以直接点「插入接片」插入上次选中的接片。</p>
      <button type="button" className="v2-modal-close" onClick={onClose}>合上配电板</button>
    </div>
  )
}

// 旧广播调谐：转动旋钮连续改变指针/噪声/信号表/清晰度；锁定后播《沿江走》，可失谐重听。
export function TunerPanel({ snap, onKnob, onReplay, onClose }) {
  const tuner = snap?.tuner || {}
  const signal = tuner.signal || 0
  const knob = tuner.knob ?? 0.2
  const powered = !!tuner.powered
  const tapeIn = !!tuner.tapeIn
  const knobRef = useRef(null)
  const dragRef = useRef(null)
  const onPointerDown = e => {
    dragRef.current = { x: e.clientX, k: knob }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = e => {
    if (!dragRef.current) return
    const dk = (e.clientX - dragRef.current.x) / 220
    onKnob(Math.min(1, Math.max(0, dragRef.current.k + dk)))
  }
  const onPointerUp = () => { dragRef.current = null }
  const needle = 6 + knob * 88
  const notch = 6 + 0.675 * 88
  return (
    <div className="v2-modal v2-tuner-panel" role="dialog" aria-label="调谐旧广播">
      <h3>旧广播调谐</h3>
      <p className="v2-modal-sub">
        {!powered ? '监听回路还没有通电。先去门边分配板把「监听」接上。'
          : !tapeIn ? '试播器里还没有磁带。抽屉里的旧磁带可以装进去。'
            : tuner.locked ? '信号锁定 · 临川台《沿江走》' : '转动旋钮，寻找刻度旁红缺口的位置。'}
      </p>
      <div className="v2-tuner-dial">
        <svg viewBox="0 0 100 34" className="v2-tuner-svg" aria-hidden="true">
          <rect x="2" y="8" width="96" height="20" rx="2" fill="#0e0c0a" stroke="#5a5040" />
          {Array.from({ length: 25 }, (_, i) => (
            <line key={i} x1={6 + i * 3.67} x2={6 + i * 3.67} y1={8} y2={i % 5 === 0 ? 15 : 12} stroke="#c8a45c" strokeWidth="0.5" />
          ))}
          <polygon points={`${notch},16 ${notch - 1.6},8 ${notch + 1.6},8`} fill="#b23a2e" />
          <line x1={needle} x2={needle} y1="6" y2="30" stroke="#e8dcc0" strokeWidth="1.1" />
        </svg>
      </div>
      <div className="v2-tuner-meter">
        <span>信号表</span>
        <div className="v2-meter-bar"><div className="v2-meter-fill" style={{ width: `${Math.round(signal * 100)}%` }} /></div>
        <span>{Math.round(signal * 100)}</span>
      </div>
      <div className="v2-tuner-knob-row">
        <button type="button" className="v2-fine" onClick={() => onKnob(Math.max(0, knob - 0.01))}>◀ 细调</button>
        <div
          ref={knobRef}
          className="v2-tuner-knob"
          style={{ transform: `rotate(${-120 + knob * 240}deg)` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="slider"
          aria-label="调谐旋钮"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={Math.round(knob * 100)}
        ><span className="v2-knob-mark" /></div>
        <button type="button" className="v2-fine" onClick={() => onKnob(Math.min(1, knob + 0.01))}>细调 ▶</button>
      </div>
      <p className="v2-tuner-sub">{tuner.subtitle || (powered && tapeIn ? '（沙沙的底噪）' : '（没有信号）')}</p>
      {tuner.heard && (
        <button type="button" className="v2-ghost" onClick={onReplay}>重听这一段</button>
      )}
      <button type="button" className="v2-modal-close" onClick={onClose}>关掉收音机</button>
    </div>
  )
}

// 调查笔记：已见事实、另标的推测、回看与三级提示。
export function NotebookPanel({ snap, onHint, onReplay, onClose, canReplay }) {
  const notes = snap?.notes || []
  const hint = snap?.hint
  return (
    <div className="v2-modal v2-notebook-panel" role="dialog" aria-label="调查笔记">
      <h3>调查笔记</h3>
      <div className="v2-note-list">
        {notes.length === 0 && <p className="v2-note-empty">还没有记下什么。屋里有些东西值得看一看。</p>}
        {notes.map(n => (
          <div key={n.key} className={`v2-note-item ${n.kind === 'guess' ? 'is-guess' : ''}`}>
            <span className="v2-note-thumb" aria-hidden="true">{n.kind === 'guess' ? '？' : '·'}</span>
            <div>
              <span className="v2-note-tag">{n.kind === 'guess' ? '推测（未证实）' : '已见'}</span>
              <p>{n.text}</p>
            </div>
          </div>
        ))}
      </div>
      {hint && (
        <div className="v2-hint-box">
          <p><span className="v2-note-tag">提示（第 {hint.level + 1} 级）</span>{hint.text}</p>
          <button type="button" className="v2-ghost" onClick={onHint}>再给一点提示</button>
        </div>
      )}
      <div className="v2-replay-row">
        <button type="button" className="v2-replay-btn" disabled={!canReplay.call} onClick={() => onReplay('call')}>重听来电</button>
        <button type="button" className="v2-replay-btn" disabled={!canReplay.broadcast} onClick={() => onReplay('broadcast')}>重听广播</button>
        <button type="button" className="v2-replay-btn" disabled={!canReplay.intro} onClick={() => onReplay('intro')}>重看开场</button>
        <button type="button" className="v2-replay-btn" disabled={!canReplay.reconstruct} onClick={() => onReplay('reconstruct')}>重看照片转场</button>
      </div>
      <button type="button" className="v2-modal-close" onClick={onClose}>合上笔记</button>
    </div>
  )
}

// 片尾：第一章标题与返回/重看/回主菜单
export function EndingPanel({ onReturn, onReplay, onMenu }) {
  return (
    <div className="v2-ending">
      <div className="v2-ending-card">
        <p className="v2-ending-kicker">序章《最后一箱档案》· 完</p>
        <h2 className="v2-ending-title">第一章</h2>
        <p className="v2-ending-sub">桥洞没有积水</p>
        <p className="v2-ending-desc">来电、年报、广播和照片都看过了。它们说的是不是同一件事，还没有答案。</p>
        <div className="v2-ending-actions">
          <button type="button" className="v2-enter" onClick={onReturn}>返回办公室</button>
          <button type="button" className="v2-link" onClick={onReplay}>重看这段</button>
          <button type="button" className="v2-link v2-link-dim" onClick={onMenu}>回主菜单</button>
        </div>
      </div>
    </div>
  )
}
