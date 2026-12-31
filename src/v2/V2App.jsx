import { useCallback, useEffect, useRef, useState } from 'react'
import { Engine } from './engine/world.js'
import { loadSettings, saveSettings, QUALITY, QUALITY_ORDER } from './engine/quality.js'

const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window)

export default function V2App() {
  const canvasRef = useRef(null)
  const engineRef = useRef(null)
  const worldRef = useRef(null)
  const captionTimer = useRef(0)
  const [started, setStarted] = useState(false)
  const [paused, setPaused] = useState(false)
  const [settings, setSettings] = useState(() => loadSettings())
  const [prompt, setPrompt] = useState(null)
  const [caption, setCaption] = useState(null)
  const [note, setNote] = useState(null)
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    const onChange = () => setLocked(!!document.pointerLockElement)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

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

  // 引擎与世界的生命周期：进入后创建，返回菜单时销毁。
  useEffect(() => {
    if (!started) return
    const canvas = canvasRef.current
    if (!canvas || engineRef.current) return
    const engine = new Engine(canvas, settings)
    engineRef.current = engine
    let world = null
    let cancelled = false
    ;(async () => {
      const { createWorld } = await import('./world/index.js')
      if (cancelled) return
      world = createWorld(engine, settings, {
        onPrompt: setPrompt,
        onCaption: showCaption,
        onNote: setNote,
        onUnlock: () => { if (!isTouch) setPaused(true) },
      })
      worldRef.current = world
      window.__v2World = world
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

  // 有遮罩时暂停渲染、清空按键并挂起调查。
  useEffect(() => {
    const overlay = paused || !!note
    engineRef.current?.setPaused(overlay)
    worldRef.current?.setPaused(overlay)
  }, [paused, note])

  // Esc 暂停；E 与世界交互。
  useEffect(() => {
    const onKey = event => {
      if (event.code === 'Escape' && started && !note) setPaused(true)
      if (event.code === 'KeyE' && started && !paused && !note && prompt) worldRef.current?.perform()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [started, paused, note, prompt])

  const resume = () => {
    setPaused(false)
    if (!isTouch) worldRef.current?.requestLock()
  }

  const backToMenu = () => {
    setStarted(false)
    setPaused(false)
    setNote(null)
    setPrompt(null)
    setCaption(null)
  }

  const qualityIndex = QUALITY_ORDER.indexOf(settings.quality)

  return (
    <div className="v2-root">
      <canvas
        ref={canvasRef}
        className="v2-canvas"
        onClick={() => { if (started && !paused && !note && !isTouch) worldRef.current?.requestLock() }}
      />

      {started && !paused && !note && !isTouch && (
        <div className="v2-crosshair" aria-hidden="true" />
      )}

      {started && !paused && !note && !!prompt && (
        <div className="v2-prompt">
          <span className="v2-prompt-key">{isTouch ? '触摸' : 'E'}</span>
          <span>{prompt}</span>
        </div>
      )}

      {started && !paused && !note && !!prompt && isTouch && (
        <button
          type="button"
          className="v2-interact-btn"
          onPointerDown={() => worldRef.current?.perform()}
        >查看</button>
      )}

      {started && !paused && !note && !!caption && (
        <div className="v2-caption">{caption}</div>
      )}

      {started && !paused && !note && isTouch && (
        <button type="button" className="v2-pause-btn" onClick={() => setPaused(true)}>暂停</button>
      )}

      {started && !paused && !note && !isTouch && !locked && (
        <div className="v2-lock-hint">点击画面锁定视角，Esc 暂停</div>
      )}

      {note && (
        <div className="v2-note-mask" onClick={() => setNote(null)}>
          <div className="v2-note" onClick={event => event.stopPropagation()}>
            <h3>{note.title}</h3>
            {note.body.map(line => <p key={line}>{line}</p>)}
            <button type="button" onClick={() => setNote(null)}>放回原处</button>
          </div>
        </div>
      )}

      {started && paused && (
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
            <button type="button" className="v2-ghost" onClick={backToMenu}>返回主菜单</button>
          </div>
        </div>
      )}

      {!started && (
        <div className="v2-overlay v2-menu">
          <div className="v2-panel">
            <p className="v2-badge">2.0 开发预览 · 第一阶段</p>
            <h1 className="v2-title">雨痕簿</h1>
            <p className="v2-slogan">被删除的雨夜</p>
            <p className="v2-desc">
              2022 年 8 月 16 日深夜，旧气象站拆除前夜。
              窗外暴雨倾盆，而档案里的这一天，降水量为零。
            </p>
            <button type="button" className="v2-primary" onClick={() => setStarted(true)}>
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
