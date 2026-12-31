import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { Tool } from './Atmosphere.jsx'

export default function Dialog({ title, close, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={close} onClick={e => {
    if (e.target === ref.current) close()
  }}>
    <div className="dialog-body">
      <div className="dialog-head"><h2 id="dialog-title">{title}</h2><Tool name="关闭" icon={X} onClick={close}/></div>
      {children}
    </div>
  </dialog>
}
