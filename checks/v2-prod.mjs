import { build } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import assert from 'node:assert/strict'

// #003A A5：内存构建正式产物，核验双入口存在，且所有 chunk 不含开发态全局与调试/传送接口。
const root = fileURLToPath(new URL('..', import.meta.url))
const result = await build({
  root,
  configFile: fileURLToPath(new URL('../vite.config.js', import.meta.url)),
  logLevel: 'silent',
  build: { write: false },
})
const outputs = Array.isArray(result) ? result.flatMap(r => r.output) : result.output
const chunks = outputs.filter(o => o.type === 'chunk')
const htmls = outputs.filter(o => o.type === 'asset' && o.fileName.endsWith('.html')).map(o => o.fileName)
assert.ok(htmls.includes('index.html'), `缺少 1.0 入口: ${htmls.join(', ')}`)
assert.ok(htmls.includes('v2.html'), `缺少 2.0 入口: ${htmls.join(', ')}`)

const FORBIDDEN = [
  '__v2World', '__v2Stats', 'debugTeleport', 'debugSeekIntro',
  'introRef', 'inspectRef', 'stationRef', 'controlsRef', 'rainRef', 'audioRef', 'getPhoneCordEnd',
]
let v2Bytes = 0
for (const chunk of chunks) {
  v2Bytes += chunk.code.length
  for (const token of FORBIDDEN) {
    assert.ok(!chunk.code.includes(token), `正式产物 ${chunk.fileName} 不应包含开发接口 ${token}`)
  }
}
console.log(`v2 生产产物检查通过：双入口 ${htmls.join(' / ')}，${chunks.length} 个 chunk（共 ${(v2Bytes / 1024).toFixed(0)} KB）均不含开发态全局与调试接口`)
