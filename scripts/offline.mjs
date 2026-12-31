import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// 离线包只包含 1.0 档案版：使用独立构建配置（不读 vite.config.js），
// 即使主配置增加多入口，也不会把 2.0 的 Three.js 资源带进离线包。
const { output } = await build({
  configFile: false,
  root: fileURLToPath(new URL('..', import.meta.url)),
  base: './',
  plugins: [react()],
  build: { write: false, assetsInlineLimit: 8_000_000, cssCodeSplit: false },
})
const assets = output.filter(a => a.type === 'asset')
const chunks = output.filter(a => a.type === 'chunk')
if (chunks.length !== 1 || assets.length !== 2) throw new Error('离线包需要单个脚本、样式和入口页')
const css = assets.find(a => a.fileName.endsWith('.css')).source
const page = assets.find(a => a.fileName === 'index.html').source
const icon = await readFile('public/mark.svg', 'base64')
const modules = ['react','react-dom','scheduler','lucide-react','@fontsource/ma-shan-zheng']
const notices = await Promise.all(modules.map(async name => {
  const text = await readFile(`node_modules/${name}/LICENSE`, 'utf8')
  return `${name}\n${text}`
}))
const licenses = [await readFile('LICENSE', 'utf8'), ...notices].join('\n\n').replaceAll('--','- -')
const html = page
  .replace('./mark.svg', `data:image/svg+xml;base64,${icon}`)
  .replace(/<link rel="stylesheet"[^>]+>/, () => `<style>${css}</style>`)
  .replace(/<script type="module"[^>]+><\/script>/, () => `<script type="module">${chunks[0].code.replaceAll('</script', '<\\/script')}</script>`)
  .replace('</html>', () => `<!--\n${licenses}\n-->\n</html>`)
if (html.includes('./assets/') || !html.includes('data:font/woff2')) throw new Error('离线包中存在未内联的资源')
await mkdir('dist', { recursive: true })
await writeFile('dist/rain-trace.html', html)
console.log('已打包 dist/rain-trace.html')
