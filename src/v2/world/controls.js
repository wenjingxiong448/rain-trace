import { resolveCircle } from '../engine/collision.js'

// 第一人称控制：桌面指针锁定 + WASD，移动端左半屏摇杆、右半屏滑动观察。
const KEYMAP = {
  KeyW: 'f', ArrowUp: 'f',
  KeyS: 'b', ArrowDown: 'b',
  KeyA: 'l', ArrowLeft: 'l',
  KeyD: 'r', ArrowRight: 'r',
}

const WALK_SPEED = 2.1
const EYE_HEIGHT = 1.62
const PLAYER_RADIUS = 0.28
// 房间内边界：墙体内侧再留出身位，任何情况不允许越界。
const BOUNDS = { minX: -3.12, maxX: 3.12, minZ: -1.32, maxZ: 1.32 }

function clampToBounds(x, z) {
  return {
    x: Math.min(Math.max(x, BOUNDS.minX), BOUNDS.maxX),
    z: Math.min(Math.max(z, BOUNDS.minZ), BOUNDS.maxZ),
  }
}

export class FirstPersonControls {
  constructor({ canvas, camera, colliders, getSensitivity, onUnlock }) {
    this.canvas = canvas
    this.camera = camera
    this.colliders = colliders
    this.getSensitivity = getSensitivity
    this.onUnlock = onUnlock
    this.keys = { f: 0, b: 0, l: 0, r: 0 }
    this.joy = { id: null, active: false, x: 0, z: 0, sx: 0, sy: 0 }
    this.lookId = null
    this.lx = 0
    this.ly = 0
    this.yaw = 0
    this.pitch = 0
    this.locked = false
    this.paused = false
    this.moveLocked = false
    this.lookLimit = null
    this.bobT = 0
    // 出生点必须在边界内且不与任何碰撞体重叠。
    const spawn = clampToBounds(camera.position.x, camera.position.z)
    camera.position.x = spawn.x
    camera.position.z = spawn.z

    this.onKeyDown = event => {
      if (this.paused) return
      const key = KEYMAP[event.code]
      if (key) {
        this.keys[key] = 1
        event.preventDefault()
      }
    }
    this.onKeyUp = event => {
      const key = KEYMAP[event.code]
      if (key) this.keys[key] = 0
    }
    this.onMouseMove = event => {
      if (this.locked && !this.paused) this.look(event.movementX, event.movementY)
    }
    this.onLockChange = () => {
      const was = this.locked
      this.locked = document.pointerLockElement === this.canvas
      if (was && !this.locked && !this.paused) this.onUnlock?.()
    }
    this.onTouchStart = event => {
      if (this.paused) return
      for (const touch of event.changedTouches) {
        if (touch.clientX < window.innerWidth * 0.45 && this.joy.id === null) {
          this.joy.id = touch.identifier
          this.joy.sx = touch.clientX
          this.joy.sy = touch.clientY
          this.joy.active = true
        } else if (this.lookId === null) {
          this.lookId = touch.identifier
          this.lx = touch.clientX
          this.ly = touch.clientY
        }
      }
    }
    this.onTouchMove = event => {
      if (this.paused) return
      for (const touch of event.changedTouches) {
        if (touch.identifier === this.joy.id) {
          const dx = (touch.clientX - this.joy.sx) / 56
          const dy = (touch.clientY - this.joy.sy) / 56
          const len = Math.hypot(dx, dy)
          const clamp = len > 1 ? 1 / len : 1
          this.joy.x = dx * clamp
          this.joy.z = -dy * clamp
        } else if (touch.identifier === this.lookId) {
          this.look((touch.clientX - this.lx) * 1.7, (touch.clientY - this.ly) * 1.7)
          this.lx = touch.clientX
          this.ly = touch.clientY
        }
      }
      event.preventDefault()
    }
    this.onTouchEnd = event => {
      for (const touch of event.changedTouches) {
        if (touch.identifier === this.joy.id) {
          this.joy.id = null
          this.joy.active = false
          this.joy.x = 0
          this.joy.z = 0
        }
        if (touch.identifier === this.lookId) this.lookId = null
      }
    }

    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    document.addEventListener('mousemove', this.onMouseMove)
    document.addEventListener('pointerlockchange', this.onLockChange)
    this.canvas.addEventListener('touchstart', this.onTouchStart, { passive: true })
    this.canvas.addEventListener('touchmove', this.onTouchMove, { passive: false })
    this.canvas.addEventListener('touchend', this.onTouchEnd)
    this.canvas.addEventListener('touchcancel', this.onTouchEnd)
  }

  look(dx, dy) {
    if (this.paused) return
    const scale = 0.0022 * this.getSensitivity()
    let yaw = this.yaw - dx * scale
    let pitch = Math.min(Math.max(this.pitch - dy * scale, -1.35), 1.35)
    // 接听近景等状态下的视角范围限制
    if (this.lookLimit) {
      const l = this.lookLimit
      yaw = Math.min(Math.max(yaw, l.yaw - l.yawRange), l.yaw + l.yawRange)
      pitch = Math.min(Math.max(pitch, l.pitch - l.pitchRange), l.pitch + l.pitchRange)
    }
    this.yaw = yaw
    this.pitch = pitch
  }

  // 接听近景：锁住移动、限制视角范围，可主动放回退出
  setMoveLocked(locked) {
    this.moveLocked = locked
    if (locked) {
      this.keys.f = this.keys.b = this.keys.l = this.keys.r = 0
      this.joy.active = false
      this.joy.x = 0
      this.joy.z = 0
    }
  }

  setLookLimits(limit) {
    this.lookLimit = limit
  }

  requestLock() {
    try {
      // 无手势调用时浏览器会拒绝（Promise reject），静默忽略，由界面提示用户点击画面锁定
      const result = this.canvas.requestPointerLock()
      if (result && typeof result.catch === 'function') result.catch(() => {})
    } catch { /* 无指针锁定环境时忽略 */ }
  }

  // 演出结束时把玩家放到指定站位与朝向（位置会被夹在房间边界内）。
  place(position, lookAt) {
    const dirX = lookAt.x - position.x
    const dirY = lookAt.y - position.y
    const dirZ = lookAt.z - position.z
    this.yaw = Math.atan2(-dirX, -dirZ)
    this.pitch = Math.max(-1.35, Math.min(1.35, Math.atan2(dirY, Math.hypot(dirX, dirZ))))
    const safe = clampToBounds(position.x, position.z)
    this.camera.position.set(safe.x, EYE_HEIGHT, safe.z)
    this.bobT = 0
    this.camera.rotation.set(this.pitch, this.yaw, 0)
  }

  setPaused(paused) {
    this.paused = paused
    if (paused) {
      // 切模式 / 暂停 / 失焦时清空全部残留输入：按键、摇杆、触摸观察与指针
      this.keys.f = this.keys.b = this.keys.l = this.keys.r = 0
      this.joy.active = false
      this.joy.id = null
      this.joy.x = 0
      this.joy.z = 0
      this.lookId = null
    }
  }

  update(dt) {
    if (this.paused) return
    let mx = this.keys.r - this.keys.l
    let mz = this.keys.f - this.keys.b
    if (this.joy.active) {
      mx = this.joy.x
      mz = this.joy.z
    }
    const len = Math.hypot(mx, mz)
    const pos = this.camera.position
    if (!this.moveLocked && len > 0.02) {
      const scale = Math.min(len, 1) / len
      mx *= scale
      mz *= scale
      const sin = Math.sin(this.yaw)
      const cos = Math.cos(this.yaw)
      const dx = (cos * mx - sin * mz) * WALK_SPEED * dt
      const dz = (-sin * mx - cos * mz) * WALK_SPEED * dt
      const moved = resolveCircle(pos.x + dx, pos.z + dz, PLAYER_RADIUS, this.colliders)
      const safe = clampToBounds(moved.x, moved.z)
      pos.x = safe.x
      pos.z = safe.z
      this.bobT += dt * WALK_SPEED * 2.4
      pos.y = EYE_HEIGHT + Math.sin(this.bobT) * 0.018
    } else {
      pos.y += (EYE_HEIGHT - pos.y) * Math.min(dt * 8, 1)
    }
    this.camera.rotation.set(this.pitch, this.yaw, 0)
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    document.removeEventListener('mousemove', this.onMouseMove)
    document.removeEventListener('pointerlockchange', this.onLockChange)
    this.canvas.removeEventListener('touchstart', this.onTouchStart)
    this.canvas.removeEventListener('touchmove', this.onTouchMove)
    this.canvas.removeEventListener('touchend', this.onTouchEnd)
    this.canvas.removeEventListener('touchcancel', this.onTouchEnd)
  }
}
