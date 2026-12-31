import { useCallback, useEffect, useRef, useState } from 'react'
import { Engine } from './engine/world.js'
import { loadSettings, saveSettings, QUALITY, QUALITY_ORDER } from './engine/quality.js'

const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window)

// 模式状态机：menu（主菜单）→ explore（探索）→ inspect（查看物品）→ paused（暂停）。
export default function V2App() {
  const canvasRef = useRef(null)
  const engineRef = useRef(null)
  const worldRef = useRef(null)
  const captionTimer = useRef(0)
  const veilRef = useRef(null)
  const pendingSkip = useRef(false)
  const [mode, setMode] = useState('menu')
  const [settings, setSettings] = useState(() => loadSettings())
  const [prompt, setPrompt] = useState(null)
  const [caption, setCaption] = useState(null)
  const [note, setNote] = useState(null)
  const [inspect, setInspect] = useState(null)
  const [locked, setLocked] = useState(false)
  const [glError, setGlError] = useState(false)

  const started = mode !== 'menu'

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
    captionTimer.current = setTimeout(() => setCaption(null), 4200)
  }, [])

  // 引擎与世界的生命周期：进入后创建，返回主菜单时销毁。
  useEffect(() => {
    if (!started) return
    const canvas = canvasRef.current
    if (!canvas || engineRef.current) return
    let engine
    try {
      engine = new Engine(canvas, settings)
    } catch {
      // WebGL 初始化失败：给出友好提示而不是黑屏。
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
      world = createWorld(engine, settings, {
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
          if (veilRef.current) veilRef.current.style.opacity = String(alpha)
        },
        onIntroDone: () => {
          setMode('explore')
          if (!isTouch) worldRef.current?.requestLock()
        },
        onUnlock: () => setMode(m => (m === 'explore' && !isTouch ? 'paused' : m)),
      })
      worldRef.current = world
      window.__v2World = world
      if (mode === 'intro') {
        world.startIntro()
        // 世界加载期间就点了跳过：立即执行
        if (pendingSkip.current) {
          pendingSkip.current = false
          world.skipIntro()
        }
      }
    })()
    return () => {
      cancelled = true
      world?.dispose()
      engine.dispose()
      engineRef.current = null
      worldRef.current = null
      delete window.__v2World
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, showCaption])

  // 模式驱动的暂停语义：暂停冻结渲染与声音；查看物品只冻结操作，雨声继续。
  // 任何非探索模式都主动释放指针锁定，避免鼠标被画布捕获无法操作界面。
  useEffect(() => {
    engineRef.current?.setPaused(mode === 'paused' || glError)
    worldRef.current?.setPaused(mode !== 'explore', { suspendAudio: mode === 'paused' })
    if (mode !== 'explore') document.exitPointerLock?.()
  }, [mode, glError])

  useEffect(() => {
    const onChange = () => setLocked(!!document.pointerLockElement)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

  // 失焦或切换标签时自动暂停。
  useEffect(() => {
    const suspend = () => setMode(m => (m === 'explore' ? 'paused' : m))
    window.addEventListener('blur', suspend)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) suspend()
    })
    return () => window.removeEventListener('blur', suspend)
  }, [])

  // Esc 优先关闭当前查看界面；E 在探索时交互、在检查时放回；开场时 Esc/空格跳过。
  useEffect(() => {
    const onKey = event => {
      if (mode === 'intro' && (event.code === 'Escape' || event.code === 'Space')) {
        skipIntro()
        return
      }
      if (event.code === 'Escape') {
        if (glError) return
        if (mode === 'inspect') {
          if (inspect) worldRef.current?.endInspect()
          else closeNote()
        } else if (mode === 'explore') setMode('paused')
        else if (mode === 'paused' && !note) resume()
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

  const skipIntro = () => {
    if (worldRef.current) worldRef.current.skipIntro()
    else pendingSkip.current = true
  }

  const resume = () => {
    setMode('explore')
    if (!isTouch) worldRef.current?.requestLock()
  }

  const closeNote = () => {
    setNote(null)
    setMode('explore')
    if (!isTouch) worldRef.current?.requestLock()
  }

  const backToMenu = () => {
    document.exitPointerLock?.()
    setMode('menu')
    setNote(null)
    setPrompt(null)
    setCaption(null)
    setGlError(false)
  }

  const retryGl = () => window.location.reload()

  const qualityIndex = QUALITY_ORDER.indexOf(settings.quality)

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
          <div ref={veilRef} className="v2-intro-veil" style={{ opacity: 1 }} aria-hidden="true" />
          <button type="button" className="v2-skip-intro" onClick={skipIntro}>
            跳过开场 ›
          </button>
          <p className="v2-intro-tip">雨夜 · 旧气象站</p>
        </>
      )}

      {started && !glError && mode === 'explore' && (
        <div className={`v2-crosshair ${isTouch ? 'v2-crosshair-touch' : ''}`} aria-hidden="true" />
      )}

      {mode === 'explore' && !!prompt && (
        <div className="v2-prompt">
          <span className="v2-prompt-key">{isTouch ? '触摸' : 'E'}</span>
          <span>{prompt}</span>
        </div>
      )}

      {mode === 'explore' && !!prompt && isTouch && (
        <button type="button" className="v2-interact-btn" onPointerDown={perform}>查看</button>
      )}

      {mode === 'explore' && !!caption && (
        <div className="v2-caption">{caption}</div>
      )}

      {mode === 'explore' && isTouch && (
        <button type="button" className="v2-pause-btn" onClick={() => setMode('paused')}>暂停</button>
      )}

      {mode === 'explore' && !isTouch && !locked && !glError && (
        <div className="v2-lock-hint">点击画面锁定视角，Esc 暂停</div>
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
            <div className="v2-setting">
              <label>画质</label>
              <button
                type="button"
                onClick={() => updateSettings({ quality: QUALITY_ORDER[(qualityIndex + 1) % QUALITY_ORDER.length] })}
              >{QUALITY[settings.quality].label}</button>
            </div>
            <div className="v2-setting">
              <label>镜头速度</label>
              <input
                type="range" min="0.4" max="2" step="0.1" value={settings.sensitivity}
                onChange={event => updateSettings({ sensitivity: Number(event.target.value) })}
              />
            </div>
            <div className="v2-setting">
              <label>音量</label>
              <input
                type="range" min="0" max="1" step="0.05" value={settings.volume}
                onChange={event => updateSettings({ volume: Number(event.target.value) })}
              />
            </div>
            <div className="v2-setting">
              <label>闪电</label>
              <button
                type="button"
                onClick={() => updateSettings({ lightning: !settings.lightning })}
              >{settings.lightning ? '开' : '关'}</button>
            </div>
            <div className="v2-setting">
              <label>动态效果</label>
              <button
                type="button"
                onClick={() => updateSettings({ motion: settings.motion === 'full' ? 'reduced' : 'full' })}
              >{settings.motion === 'full' ? '标准' : '减弱'}</button>
            </div>
            <button type="button" className="v2-ghost" onClick={backToMenu}>返回主菜单</button>
          </div>
        </div>
      )}

      {mode === 'menu' && (
        <div className="v2-overlay v2-menu">
          <div className="v2-panel">
            <p className="v2-badge">2.0 开发预览 · 第一阶段</p>
            <h1 className="v2-title">雨痕簿</h1>
            <p className="v2-slogan">被删除的雨夜</p>
            <p className="v2-desc">
              2022 年 8 月 16 日深夜，旧气象站拆除前夜。
              窗外暴雨倾盆，而档案里的这一天，降水量为零。
            </p>
            <button type="button" className="v2-primary" onClick={() => setMode('intro')}>
              进入旧气象站
            </button>
            <div className="v2-setting">
              <label>画质</label>
              <button
                type="button"
                onClick={() => updateSettings({ quality: QUALITY_ORDER[(qualityIndex + 1) % QUALITY_ORDER.length] })}
              >{QUALITY[settings.quality].label}</button>
            </div>
            <div className="v2-setting">
              <label>镜头速度</label>
              <input
                type="range" min="0.4" max="2" step="0.1" value={settings.sensitivity}
                onChange={event => updateSettings({ sensitivity: Number(event.target.value) })}
              />
            </div>
            <div className="v2-setting">
              <label>音量</label>
              <input
                type="range" min="0" max="1" step="0.05" value={settings.volume}
                onChange={event => updateSettings({ volume: Number(event.target.value) })}
              />
            </div>
            <p className="v2-hint">
              {isTouch
                ? '左侧拖动移动，右侧滑动观察，靠近物件时点击「查看」。'
                : 'WASD 移动，鼠标观察，靠近物件按 E 查看，Esc 暂停。'}
            </p>
            <a className="v2-back" href="./index.html">返回 1.0 档案版</a>
          </div>
        </div>
      )}
    </div>
  )
}
