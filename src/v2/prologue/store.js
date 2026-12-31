// 序章独立 IndexedDB 存档：库名与 1.0 完全分离，带版本与校验和，
// 保留上一份有效快照（current / previous），拒绝旧序号覆盖新进度。
import { deserializeRecord, serializeState } from './state.js'

const DB_NAME = 'rain-trace-v2'
const STORE = 'prologue'
const DB_VERSION = 1

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持本地存档'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('无法打开本地存档'))
  })
}

function idbGet(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const req = tx.objectStore(STORE).get(key)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function idbSet(db, key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    if (value === undefined) store.delete(key)
    else store.put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error || new Error('写入存档失败'))
    tx.onabort = () => reject(tx.error || new Error('写入存档被中止'))
  })
}

// 读取：current 校验失败则回退 previous；都坏则报告 corrupt；环境不可用报告 unavailable
export async function loadSave() {
  let db
  try {
    db = await openDb()
    const current = await idbGet(db, 'current')
    const state = deserializeRecord(current)
    if (state) return { state, source: 'current' }
    const previous = await idbGet(db, 'previous')
    const prevState = deserializeRecord(previous)
    if (prevState) return { state: prevState, source: 'previous', recovered: true }
    if (current !== undefined || previous !== undefined) return { state: null, source: 'corrupt' }
    return { state: null, source: 'empty' }
  } catch (error) {
    return { state: null, source: 'unavailable', error: String((error && error.message) || error) }
  } finally {
    try { db?.close() } catch { /* 忽略 */ }
  }
}

let queue = Promise.resolve()

// 写入：串行队列；先把旧 current 挪到 previous；序号不大于现有存档则拒绝（防旧写入覆盖新进度）。
export function saveState(state) {
  const task = queue.then(async () => {
    let db
    try {
      db = await openDb()
      const current = await idbGet(db, 'current')
      const curState = deserializeRecord(current)
      if (curState && state.seq <= curState.seq) return { ok: false, stale: true }
      if (current !== undefined) await idbSet(db, 'previous', current)
      await idbSet(db, 'current', serializeState(state))
      return { ok: true }
    } catch (error) {
      return { ok: false, error: String((error && error.message) || error) }
    } finally {
      try { db?.close() } catch { /* 忽略 */ }
    }
  })
  queue = task.then(() => undefined, () => undefined)
  return task
}

export async function clearSave() {
  let db
  try {
    db = await openDb()
    await idbSet(db, 'current', undefined)
    await idbSet(db, 'previous', undefined)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: String((error && error.message) || error) }
  } finally {
    try { db?.close() } catch { /* 忽略 */ }
  }
}

// 测试辅助：直接读写原始记录（用于模拟损坏与版本不符）
export async function __debugWriteRaw(key, value) {
  const db = await openDb()
  try { await idbSet(db, key, value) } finally { db.close() }
}

export async function __debugReadRaw(key) {
  const db = await openDb()
  try { return await idbGet(db, key) } finally { db.close() }
}
