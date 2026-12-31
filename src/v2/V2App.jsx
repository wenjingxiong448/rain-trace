import { useCallback, useEffect, useRef, useState } from 'react'
import { Engine } from './engine/world.js'
import { loadSettings, saveSettings, QUALITY, QUALITY_ORDER } from './engine/quality.js'

const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window)

// 设置行：主菜单设置界面与暂停面板共用
function SettingsRows({ settings, onChange }) {
  const qualityIndex = QUALITY_ORDER.indexOf(settings.quality)
  return (
    <>
      <div className="v2-setting">
        <label>画质</label>
        <button
          type="button"
          onClick={() => onChange({ quality: QUALITY_ORDER[(qualityIndex + 1) % QUALITY_ORDER.length] })}
        >{QUALITY[settings.quality].label}</button>
      </div>
      <div className="v2-setting">
        <label>镜头速度</label>
        <input
          type="range" min="0.4" max="2" step="0.1" value={settings.sensitivity}
          onChange={event => onChange({ sensitivity: Number(event.target.value) })}
        />
      </div>
      <div className="v2-setting">
        <label>音量</label>
        <input
          type="range" min="0" max="1" step="0.05" value={settings.volume}
          onChange={event => onChange({ volume: Number(event.target.value) })}
        />
      </div>
      <div className="v2-setting">
        <label>闪电</label>
        <button
          type="button"
          onClick={() => onChange({ lightning: !settings.lightning })}
        >{settings.lightning ? '开' : '关'}</button>
      </div>
      <div className="v2-setting">
        <label>动态效果</label>
        <button
          type="button"
          onClick={() => onChange({ motion: settings.motion === 'full' ? 'reduced' : 'full' })}
        >{settings.motion === 'full' ? '标准' : '减弱'}</button>
      </div>
    </>
  )
}

// 模式状态机：menu（主菜单/动态3D背景）→ intro（开场演出）→ explore（探索）→ inspect（查看物品）→ paused（暂停）。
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
    captionTimer.current = setTimeout(() => {
      captionTimer.current = 0
      setCaption(null)
    }, 4200)
  }, [])

  // 暂停入口：记录暂停前的模式，恢复时回到原状态与原时刻。
  const pauseGame = useCallback(() => {
    setMode(m => {
      if (m === 'explore' || m === 'intro' || m === 'inspect') {
        resumeModeRef.current = m
        return 'paused'
      }
      return m
    })
  }, [])

  // 按模式把状态应用到世界；世界异步创建完成与模式切换时都会调用。
  const applyMode = useCallback(m => {
    const engine = engineRef.current
    const world = worldRef.current
    if (!engine || !world) return
    engine.setPaused(m === 'paused' || glErrorRef.current)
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
    } else if (m === 'inspect') {
      world.setPaused(true, { suspendAudio: false })
    } else if (m === 'paused') {
      world.setPaused(true, { suspendAudio: true })
    }
    if (m !== 'explore') document.exitPointerLock?.()
  }, [])

  // 世界生命周期：挂载即创建（主菜单背景为动态 3D 办公室），返回主菜单时销毁重建。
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
        onNote: content => {
          setNote(content)
          setMode('inspect')
          document.exitPointerLock?.()
        },
        onInspect: ({ title }) => {
          setInspect({ title })
          setMode('inspect')
          document.exitPointerLock?.()
        },
        onInspectEnd: () => {
          setInspect(null)
          setMode('explore')
          if (!isTouch) worldRef.current?.requestLock()
        },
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

  useEffect(() => {
    applyMode(mode)
  }, [mode, glError, gen, applyMode])

  // 字幕计时随暂停冻结：暂停时记下剩余时间，恢复后按剩余时间继续。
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
      captionTimer.current = setTimeout(() => {
        captionTimer.current = 0
        setCaption(null)
      }, remain)
    }
  }, [mode])

  useEffect(() => {
    const onChange = () => setLocked(!!document.pointerLockElement)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

  // 失焦或切换标签时，探索/片头/检查一律暂停到原状态。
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

  // Esc 优先关闭当前查看界面；E 在探索时交互、在检查时放回；
  // 开场时 Esc 暂停、空格跳过（暂停与跳过互不冲突）。
  useEffect(() => {
    const onKey = event => {
      if (mode === 'intro' && event.code === 'Space') {
        skipIntro()
        return
      }
      if (event.code === 'Escape') {
        if (glError) return
        if (mode === 'inspect') {
          if (inspect) worldRef.current?.endInspect()
          else closeNote()
        } else if (mode === 'explore' || mode === 'intro') pauseGame()
        else if (mode === 'paused') resume()
      }
      if (event.code === 'KeyE') {
        if (event.repeat) return
        if (mode === 'inspect' && inspect) worldRef.current?.endInspect()
        else if (mode === 'explore' && prompt) worldRef.current?.perform()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const backToMenu = () => {
    document.exitPointerLock?.()
    setMode('menu')
    setMenuView('title')
    setNote(null)
    setInspect(null)
    setPrompt(null)
    setCaption(null)
    setGen(g => g + 1)
  }

  const retryGl = () => window.location.reload()

  const perform = () => {
    worldRef.current?.perform()
    navigator.vibrate?.(15)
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
            <p className="v2-desc">
              你的浏览器暂不支持 WebGL 3D 画面，或图形服务刚刚中断。
              可以尝试重试，或返回 1.0 档案版继续调查。
            </p>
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
          {!!prompt && isTouch && (
            <button type="button" className="v2-interact-btn" onPointerDown={perform}>查看</button>
          )}
          {isTouch && (
            <button type="button" className="v2-pause-btn" onClick={() => pauseGame()}>暂停</button>
          )}
          {!isTouch && !locked && !glError && (
            <div className="v2-lock-hint">点击画面锁定视角，Esc 暂停</div>
          )}
        </>
      )}

      {(mode === 'explore' || mode === 'paused') && !!caption && (
        <div className="v2-caption">{caption}</div>
      )}

      {mode === 'inspect' && inspect && (
        <>
          <div className="v2-inspect-vignette" aria-hidden="true" />
          <div className="v2-inspect-bar">
            <span className="v2-inspect-title">{inspect.title}</span>
            <span className="v2-inspect-hint">{isTouch ? '单指旋转 · 放回' : '拖动旋转 · 滚轮缩放 · Esc 放回'}</span>
          </div>
          <button type="button" className="v2-inspect-back" onClick={() => worldRef.current?.endInspect()}>放回原处</button>
        </>
      )}

      {mode === 'inspect' && note && (
        <div className="v2-note-mask" onClick={closeNote}>
          <div className="v2-note" onClick={event => event.stopPropagation()}>
            <h3>{note.title}</h3>
            {note.body.map(line => <p key={line}>{line}</p>)}
            <button type="button" onClick={closeNote}>放回原处</button>
          </div>
        </div>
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
              <button type="button" className="v2-enter" onClick={() => setMode('intro')}>
                进入旧气象站
              </button>
              <button type="button" className="v2-link" onClick={() => setMenuView(v => (v === 'settings' ? 'title' : 'settings'))}>
                设置
              </button>
              <a className="v2-link v2-link-dim" href="./index.html">1.0 档案版</a>
            </div>
          </div>
          {menuView === 'settings' && (
            <div className="v2-settings-panel">
              <h2>设置</h2>
              <SettingsRows settings={settings} onChange={updateSettings} />
              <button type="button" className="v2-ghost" onClick={() => setMenuView('title')}>返回</button>
            </div>
          )}
          <p className="v2-title-foot">
            {isTouch
              ? '左侧拖动移动 · 右侧滑动观察 · 靠近物件点「查看」'
              : 'WASD 移动 · 鼠标观察 · E 交互 · Esc 暂停'}
          </p>
        </div>
      )}
    </div>
  )
}
