import { useCallback, useEffect, useRef, useState } from 'react'
import { Engine } from './engine/world.js'
import { loadSettings, saveSettings, QUALITY, QUALITY_ORDER } from './engine/quality.js'
import { loadSave, clearSave } from './prologue/store.js'
import { BoardPanel, TunerPanel, NotebookPanel, EndingPanel } from './ui/Panels.jsx'

const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window)

function SettingsRows({ settings, onChange }) {
  const qualityIndex = QUALITY_ORDER.indexOf(settings.quality)
  return (
    <>
      <div className="v2-setting">
        <label>画质</label>
        <button type="button" onClick={() => onChange({ quality: QUALITY_ORDER[(qualityIndex + 1) % QUALITY_ORDER.length] })}>{QUALITY[settings.quality].label}</button>
      </div>
      <div className="v2-setting">
        <label>镜头速度</label>
        <input type="range" min="0.4" max="2" step="0.1" value={settings.sensitivity} onChange={e => onChange({ sensitivity: Number(e.target.value) })} />
      </div>
      <div className="v2-setting">
        <label>音量</label>
        <input type="range" min="0" max="1" step="0.05" value={settings.volume} onChange={e => onChange({ volume: Number(e.target.value) })} />
      </div>
      <div className="v2-setting">
        <label>闪电</label>
        <button type="button" onClick={() => onChange({ lightning: !settings.lightning })}>{settings.lightning ? '开' : '关'}</button>
      </div>
      <div className="v2-setting">
        <label>动态效果</label>
        <button type="button" onClick={() => onChange({ motion: settings.motion === 'full' ? 'reduced' : 'full' })}>{settings.motion === 'full' ? '标准' : '减弱'}</button>
      </div>
      <div className="v2-setting">
        <label>视力辅助</label>
        <button type="button" onClick={() => onChange({ assist: !settings.assist })}>{settings.assist ? '开' : '关'}</button>
      </div>
    </>
  )
}

// 模式状态机：menu → intro → explore → inspect → paused；panel（分配板/调谐/手记）、reconstruct（照片转场）、ending。
export default function V2App() {
  const canvasRef = useRef(null)
  const engineRef = useRef(null)
  const worldRef = useRef(null)
  const captionTimer = useRef(0)
  const captionDeadline = useRef(0)
  const captionRemain = useRef(0)
  const resumeModeRef = useRef('explore')
  const lastVeil = useRef(1)
  const veilRef = useRef(null)
  const pendingSkip = useRef(false)
  const [mode, setMode] = useState('menu')
  const [gen, setGen] = useState(0)
  const [menuView, setMenuView] = useState('title')
  const [settings, setSettings] = useState(() => loadSettings())
  const [prompt, setPrompt] = useState(null)
  const [caption, setCaption] = useState(null)
  const [note, setNote] = useState(null)
  const [inspect, setInspect] = useState(null)
  const [panel, setPanel] = useState(null)
  const [prologue, setPrologue] = useState(null)
  const [reconPhase, setReconPhase] = useState(null)
  const [saveInfo, setSaveInfo] = useState({ exists: false, source: 'empty', state: null, checked: false })
  const [confirmNew, setConfirmNew] = useState(false)
  const [clearError, setClearError] = useState(null)
  const [locked, setLocked] = useState(false)
  const [glError, setGlError] = useState(false)

  const modeRef = useRef(mode)
  modeRef.current = mode
  const glErrorRef = useRef(glError)
  glErrorRef.current = glError
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const updateSettings = useCallback(next => {
    setSettings(prev => {
      const merged = { ...prev, ...next }
      saveSettings(merged)
      worldRef.current?.setSettings(merged)
      return merged
    })
  }, [])

  const showCaption = useCallback(text => {
    setCaption(text)
    clearTimeout(captionTimer.current)
    captionDeadline.current = performance.now() + 4200
    captionTimer.current = setTimeout(() => { captionTimer.current = 0; setCaption(null) }, 4200)
  }, [])

  const pauseGame = useCallback(() => {
    setMode(m => {
      if (m === 'menu' || m === 'paused') return m
      resumeModeRef.current = m
      return 'paused'
    })
  }, [])

  // 首次挂载：读取独立存档（IndexedDB）
  useEffect(() => {
    let cancelled = false
    loadSave().then(res => {
      if (cancelled) return
      setSaveInfo({ exists: !!res.state, source: res.source, state: res.state, checked: true, error: res.error })
    })
    return () => { cancelled = true }
  }, [])

  const applyMode = useCallback(m => {
    const engine = engineRef.current
    const world = worldRef.current
    if (!engine || !world) return
    engine.setPaused(m === 'paused' || glErrorRef.current)
    world.setExploring?.(m === 'explore')
    if (m === 'menu') {
      world.setPaused(true, { suspendAudio: true })
      world.setMenuBackdrop(true)
      return
    }
    world.setMenuBackdrop(false)
    if (m === 'intro') {
      world.setPaused(true, { suspendAudio: false })
      world.startIntro()
    } else if (m === 'explore') {
      world.setPaused(false, { suspendAudio: false })
    } else if (m === 'inspect' || m === 'panel' || m === 'reconstruct') {
      world.setPaused(true, { suspendAudio: false })
    } else if (m === 'paused' || m === 'ending') {
      world.setPaused(true, { suspendAudio: true })
    }
    if (m !== 'explore') document.exitPointerLock?.()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let engine
    try {
      engine = new Engine(canvas, settingsRef.current)
    } catch {
      setGlError(true)
      return
    }
    engineRef.current = engine
    engine.on('contextlost', () => setGlError(true))
    let world = null
    let cancelled = false
    ;(async () => {
      const { createWorld } = await import('./world/index.js')
      if (cancelled) return
      world = createWorld(engine, settingsRef.current, {
        onPrompt: setPrompt,
        onCaption: showCaption,
        onPrologue: snap => setPrologue(snap),
        onSaveError: msg => showCaption(`存档写入失败：${msg}。本次进度可能无法保留。`),
        onPanel: ({ type }) => {
          setPanel(type)
          setMode('panel')
          document.exitPointerLock?.()
        },
        onNote: content => { setNote(content); setMode('inspect'); document.exitPointerLock?.() },
        onInspect: ({ title }) => { setInspect({ title }); setMode('inspect'); document.exitPointerLock?.() },
        onInspectEnd: () => {
          setInspect(null)
          if (modeRef.current === 'inspect') {
            setMode('explore')
            if (!isTouch) worldRef.current?.requestLock()
          }
        },
        onReconstructStart: () => { setMode('reconstruct'); document.exitPointerLock?.() },
        onReconstructPhase: phase => setReconPhase(phase),
        onReconstructDone: () => setMode('ending'),
        onVeil: alpha => {
          lastVeil.current = alpha
          if (veilRef.current) veilRef.current.style.opacity = String(alpha)
        },
        onIntroDone: () => {
          setMode('explore')
          if (!isTouch) worldRef.current?.requestLock()
        },
        onUnlock: () => setMode(m => (m === 'explore' && !isTouch ? 'paused' : m)),
      })
      worldRef.current = world
      if (import.meta.env.DEV) window.__v2World = world
      applyMode(modeRef.current)
      if (modeRef.current === 'intro' && pendingSkip.current) {
        pendingSkip.current = false
        world.skipIntro()
      }
    })()
    return () => {
      cancelled = true
      world?.dispose()
      engine.dispose()
      engineRef.current = null
      worldRef.current = null
      if (import.meta.env.DEV) delete window.__v2World
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gen, applyMode, showCaption])

  useEffect(() => { applyMode(mode) }, [mode, glError, gen, applyMode])

  // 字幕计时随暂停冻结
  useEffect(() => {
    if (mode === 'paused') {
      if (captionTimer.current) {
        clearTimeout(captionTimer.current)
        captionTimer.current = 0
        captionRemain.current = Math.max(0, captionDeadline.current - performance.now())
      }
    } else if (captionRemain.current > 0) {
      const remain = captionRemain.current
      captionRemain.current = 0
      captionDeadline.current = performance.now() + remain
      captionTimer.current = setTimeout(() => { captionTimer.current = 0; setCaption(null) }, remain)
    }
  }, [mode])

  useEffect(() => {
    const onChange = () => setLocked(!!document.pointerLockElement)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

  // 失焦或切换标签：探索/片头/检查/面板/演出/结尾一律暂停到原状态
  useEffect(() => {
    const suspend = () => pauseGame()
    window.addEventListener('blur', suspend)
    const onVis = () => { if (document.hidden) suspend() }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('blur', suspend)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [pauseGame])

  const skipIntro = useCallback(() => {
    if (worldRef.current) worldRef.current.skipIntro()
    else pendingSkip.current = true
  }, [])

  const resume = useCallback(() => {
    const target = resumeModeRef.current || 'explore'
    setMode(target)
    if (target === 'explore' && !isTouch) worldRef.current?.requestLock()
  }, [])

  const closeNote = useCallback(() => {
    setNote(null)
    setMode('explore')
    if (!isTouch) worldRef.current?.requestLock()
  }, [])

  const closePanel = useCallback(() => {
    if (panel === 'tuner') worldRef.current?.prologue?.setTunerOpen(false)
    setPanel(null)
    setMode('explore')
    if (!isTouch) worldRef.current?.requestLock()
  }, [panel])

  const openNotebook = useCallback(() => {
    setPanel('notebook')
    setMode('panel')
    document.exitPointerLock?.()
  }, [])

  const skipReconstruct = useCallback(() => {
    worldRef.current?.endReconstruct()
    worldRef.current?.prologue?.markEndingSeen()
    setReconPhase(null)
    setMode('ending')
  }, [])

  // 键盘：Esc 优先关闭查看界面 / 暂停 / 恢复；E 交互或执行检查动作；N 手记；空格跳过开场或转场
  useEffect(() => {
    const onKey = event => {
      if (mode === 'intro' && event.code === 'Space') { skipIntro(); return }
      if (mode === 'reconstruct' && (event.code === 'Space' || event.code === 'Escape')) { skipReconstruct(); return }
      if (event.code === 'KeyN' && mode === 'explore') { openNotebook(); return }
      if (event.code === 'Escape') {
        if (glError) return
        if (mode === 'inspect') {
          if (inspect) worldRef.current?.endInspect()
          else closeNote()
        } else if (mode === 'panel') closePanel()
        else if (mode === 'explore' || mode === 'intro') pauseGame()
        else if (mode === 'paused') resume()
      }
      if (event.code === 'KeyE' && !event.repeat) {
        if (mode === 'inspect' && inspect) {
          if (prologue?.inspectAction) worldRef.current?.prologue.runInspectAction()
          else worldRef.current?.endInspect()
        } else if (mode === 'explore' && prompt) worldRef.current?.perform()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const backToMenu = async () => {
    document.exitPointerLock?.()
    if (worldRef.current?.prologue) await worldRef.current.prologue.save()
    const res = await loadSave()
    setSaveInfo({ exists: !!res.state, source: res.source, state: res.state, checked: true, error: res.error })
    setMode('menu')
    setMenuView('title')
    setNote(null)
    setInspect(null)
    setPanel(null)
    setPrompt(null)
    setCaption(null)
    setPrologue(null)
    setReconPhase(null)
    setGen(g => g + 1)
  }

  const startNew = async () => {
    const res = await clearSave()
    if (!res.ok) {
      setClearError(res.error || '未知原因')
      return
    }
    setClearError(null)
    setConfirmNew(false)
    worldRef.current?.prologue?.reset()
    setMode('intro')
  }

  const continueGame = () => {
    const saved = saveInfo.state
    if (!saved) return
    worldRef.current?.prologue?.restore(saved)
    setMode('explore')
    if (!isTouch) worldRef.current?.requestLock()
  }

  const retryGl = () => window.location.reload()
  const perform = () => { worldRef.current?.perform(); navigator.vibrate?.(15) }

  const onReplay = type => {
    const w = worldRef.current
    if (!w) return
    if (type === 'call') {
      closePanel()
      showCaption('（重听来电）')
      for (const [at, text] of [[300, '请问……十九年前的气象记录，你们还留着吗？'], [3400, '二〇〇三年，八月十七号。'], [5800, '我想知道，那天到底有没有下雨。']]) {
        setTimeout(() => showCaption(text), at)
      }
      w.prologue?.state && w.prologue.replayCallAudio?.()
    } else if (type === 'broadcast') {
      setPanel('tuner')
      setMode('panel')
      w.prologue?.setTunerOpen(true)
      w.prologue?.replayBroadcast()
    } else if (type === 'intro') {
      closePanel()
      w.prologue?.markIntroSeen()
      setMode('intro')
    } else if (type === 'reconstruct') {
      closePanel()
      w.replayReconstruct()
    }
  }

  const canReplay = {
    call: !!prologue?.facts?.callCompleted,
    broadcast: !!prologue?.facts?.broadcastHeard,
    intro: true,
    reconstruct: !!prologue?.facts?.transitionDone,
  }

  return (
    <div className="v2-root">
      <canvas
        ref={canvasRef}
        className="v2-canvas"
        onClick={() => { if (mode === 'explore' && !isTouch) worldRef.current?.requestLock() }}
      />

      {glError && (
        <div className="v2-overlay">
          <div className="v2-panel">
            <h2>画面暂时无法启动</h2>
            <p className="v2-desc">你的浏览器暂不支持 WebGL 3D 画面，或图形服务刚刚中断。可以尝试重试，或返回 1.0 档案版继续调查。</p>
            <button type="button" className="v2-primary" onClick={retryGl}>重试</button>
            <a className="v2-back" href="./index.html">返回 1.0 档案版</a>
          </div>
        </div>
      )}

      {mode === 'intro' && !glError && (
        <>
          <div ref={veilRef} className="v2-intro-veil" style={{ opacity: lastVeil.current }} aria-hidden="true" />
          <div className="v2-intro-actions">
            <button type="button" className="v2-skip-intro" onClick={pauseGame}>暂停</button>
            <button type="button" className="v2-skip-intro" onClick={skipIntro}>跳过开场 ›</button>
          </div>
          <p className="v2-intro-tip">雨夜 · 旧气象站</p>
        </>
      )}

      {mode === 'explore' && (
        <>
          <div className={`v2-crosshair ${isTouch ? 'v2-crosshair-touch' : ''}`} aria-hidden="true" />
          {!!prompt && (
            <div className="v2-prompt">
              <span className="v2-prompt-key">{isTouch ? '触摸' : 'E'}</span>
              <span>{prompt}</span>
            </div>
          )}
          {!!prompt && isTouch && <button type="button" className="v2-interact-btn" onPointerDown={perform}>查看</button>}
          <button type="button" className="v2-notebook-btn" onClick={openNotebook}>手记</button>
          {isTouch && <button type="button" className="v2-pause-btn" onClick={() => pauseGame()}>暂停</button>}
          {!isTouch && !locked && !glError && <div className="v2-lock-hint">点击画面锁定视角，Esc 暂停</div>}
        </>
      )}

      {(mode === 'explore' || mode === 'paused') && !!caption && <div className="v2-caption">{caption}</div>}

      {mode === 'inspect' && inspect && (
        <>
          <div className="v2-inspect-vignette" aria-hidden="true" />
          <div className="v2-inspect-bar">
            <span className="v2-inspect-title">{inspect.title}</span>
            <span className="v2-inspect-hint">{isTouch ? '单指旋转 · 放回' : '拖动旋转 · 滚轮缩放 · Esc 放回'}</span>
          </div>
          <div className="v2-inspect-zoom">
            <button type="button" onClick={() => worldRef.current?.inspectZoom(160)}>缩小</button>
            <button type="button" onClick={() => worldRef.current?.inspectZoom(-160)}>放大</button>
          </div>
          {prologue?.inspectAction && (
            <button type="button" className="v2-inspect-action" onClick={() => worldRef.current?.prologue.runInspectAction()}>
              {prologue.inspectAction.label}
            </button>
          )}
          <button type="button" className="v2-inspect-back" onClick={() => worldRef.current?.endInspect()}>放回原处</button>
        </>
      )}

      {mode === 'inspect' && note && (
        <div className="v2-note-mask" onClick={closeNote}>
          <div className="v2-note" onClick={e => e.stopPropagation()}>
            <h3>{note.title}</h3>
            {note.body.map(line => <p key={line}>{line}</p>)}
            <button type="button" onClick={closeNote}>放回原处</button>
          </div>
        </div>
      )}

      {mode === 'panel' && panel && (
        <div className="v2-panel-mask">
          {panel === 'board' && (
            <BoardPanel snap={prologue} onPlace={(id, slot) => worldRef.current?.prologue.setClip(id, slot)} onClose={closePanel} />
          )}
          {panel === 'tuner' && (
            <TunerPanel
              snap={prologue}
              onKnob={k => worldRef.current?.prologue.setKnob(k)}
              onReplay={() => worldRef.current?.prologue.replayBroadcast()}
              onClose={closePanel}
            />
          )}
          {panel === 'notebook' && (
            <NotebookPanel
              snap={prologue}
              onHint={() => worldRef.current?.prologue.cycleHint()}
              onReplay={onReplay}
              onClose={closePanel}
              canReplay={canReplay}
            />
          )}
        </div>
      )}

      {mode === 'reconstruct' && (
        <div className="v2-recon-overlay">
          {reconPhase === 'recon' && <div className="v2-recon-tag">证据重构 · 地点待核</div>}
          {reconPhase === 'chapter' && (
            <div className="v2-recon-chapter">
              <span>第一章</span>
              <strong>桥洞没有积水</strong>
            </div>
          )}
          <button type="button" className="v2-skip-intro v2-recon-skip" onClick={skipReconstruct}>跳过 ›</button>
        </div>
      )}

      {mode === 'ending' && (
        <EndingPanel
          onReturn={() => { worldRef.current?.endReconstruct(); setMode('explore'); if (!isTouch) worldRef.current?.requestLock() }}
          onReplay={() => worldRef.current?.replayReconstruct()}
          onMenu={backToMenu}
        />
      )}

      {mode === 'paused' && (
        <div className="v2-overlay">
          <div className="v2-panel">
            <h2>调查暂停</h2>
            <p className="v2-panel-sub">窗外的雨还在下。</p>
            <button type="button" className="v2-primary" onClick={resume}>继续调查</button>
            <SettingsRows settings={settings} onChange={updateSettings} />
            <button type="button" className="v2-ghost" onClick={backToMenu}>返回主菜单</button>
          </div>
        </div>
      )}

      {mode === 'menu' && !glError && (
        <div className="v2-title-screen">
          <div className="v2-title-block">
            <p className="v2-eyebrow">临川 · 旧气象站 · 拆迁前夜</p>
            <h1 className="v2-title-big">雨痕簿</h1>
            <div className="v2-title-rule" />
            <p className="v2-title-sub">被删除的雨夜</p>
            <p className="v2-title-time">
              调查时间：2022 年 8 月 16 日深夜
              <br />
              案发时间：2003 年 8 月 17 日
            </p>
            <div className="v2-title-actions">
              {saveInfo.exists && (
                <button type="button" className="v2-enter" onClick={continueGame}>继续调查</button>
              )}
              <button type="button" className={saveInfo.exists ? 'v2-link' : 'v2-enter'} onClick={() => (saveInfo.exists ? setConfirmNew(true) : startNew())}>
                新调查
              </button>
              <button type="button" className="v2-link" onClick={() => setMenuView(v => (v === 'settings' ? 'title' : 'settings'))}>设置</button>
              <a className="v2-link v2-link-dim" href="./index.html">1.0 档案版</a>
            </div>
            {saveInfo.checked && saveInfo.source === 'corrupt' && (
              <p className="v2-save-warn">上次的存档已损坏，无法读取。可以重新开始调查。</p>
            )}
            {saveInfo.checked && saveInfo.source === 'unavailable' && (
              <p className="v2-save-warn">当前浏览器无法使用本地存档，本次调查进度可能无法保存。</p>
            )}
            {confirmNew && (
              <div className="v2-confirm">
                <p>开始新调查会覆盖现有进度，确定吗？</p>
                <div className="v2-confirm-actions">
                  <button type="button" className="v2-primary" onClick={startNew}>确认覆盖并开始</button>
                  <button type="button" className="v2-ghost" onClick={() => { setConfirmNew(false); setClearError(null) }}>取消</button>
                </div>
                {clearError && <p className="v2-save-warn">清理旧存档失败：{clearError}。旧进度已保留，请重试或检查浏览器存储权限。</p>}
              </div>
            )}
          </div>
          {menuView === 'settings' && (
            <div className="v2-settings-panel">
              <h2>设置</h2>
              <SettingsRows settings={settings} onChange={updateSettings} />
              <button type="button" className="v2-ghost" onClick={() => setMenuView('title')}>返回</button>
            </div>
          )}
          <p className="v2-title-foot">
            {isTouch ? '左侧拖动移动 · 右侧滑动观察 · 靠近物件点「查看」' : 'WASD 移动 · 鼠标观察 · E 交互 · N 手记 · Esc 暂停'}
          </p>
        </div>
      )}
    </div>
  )
}
