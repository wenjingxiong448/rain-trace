// 画质档位与设置读写：纯逻辑，便于单元测试。
export const QUALITY = {
  low: { label: '低', pixelRatio: 1, shadows: false, shadowMap: 512, rainCount: 600, fogDensity: 0.075 },
  medium: { label: '中', pixelRatio: 1.5, shadows: true, shadowMap: 1024, rainCount: 1200, fogDensity: 0.065 },
  high: { label: '高', pixelRatio: 2, shadows: true, shadowMap: 2048, rainCount: 2000, fogDensity: 0.06 },
}

export const QUALITY_ORDER = ['low', 'medium', 'high']
export const SETTINGS_KEY = 'rain-trace-v2-settings'
export const SENSITIVITY_RANGE = [0.4, 2]
export const VOLUME_RANGE = [0, 1]

function clampNumber(value, [min, max], fallback) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export function normalizeSettings(data) {
  const fallback = { quality: 'medium', sensitivity: 1, volume: 0.7, lightning: true, motion: 'full', assist: false }
  if (!data || typeof data !== 'object') return fallback
  if (!QUALITY[data.quality]) return fallback
  return {
    quality: data.quality,
    sensitivity: clampNumber(data.sensitivity, SENSITIVITY_RANGE, fallback.sensitivity),
    volume: clampNumber(data.volume, VOLUME_RANGE, fallback.volume),
    lightning: data.lightning !== false,
    motion: data.motion === 'reduced' ? 'reduced' : 'full',
    assist: data.assist === true,
  }
}

export function loadSettings() {
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'))
  } catch {
    return normalizeSettings(null)
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)))
  } catch {
    // 隐私模式下写入失败可忽略，设置仅本次生效。
  }
}
