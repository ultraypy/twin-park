// Also ship a double-clickable HTML file. The normal Vite output stays suitable for static hosting.
import { readFile, writeFile } from 'node:fs/promises'
import { rollup } from 'rollup'

const page = await readFile('dist/index.html', 'utf8')
const entry = page.match(/<script[^>]+src="([^"]+)"/)[1]
const css = page.match(/<link rel="stylesheet"[^>]+href="([^"]+)"/)[1]
const bundle = await rollup({ input: 'dist/' + entry })
const {
  output: [{ code }],
} = await bundle.generate({ format: 'iife', inlineDynamicImports: true, compact: true })
await bundle.close()
const logo = 'data:image/svg+xml;base64,' + (await readFile('dist/mark.svg')).toString('base64')
const html = page
  .replace(/<link rel="modulepreload"[^>]*>/g, '')
  .replace(/<link rel="stylesheet"[^>]*>/, '<style>' + (await readFile('dist/' + css, 'utf8')) + '</style>')
  .replace(/<script[^>]*><\/script>/, '')
  .replace('</body>', () => '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script></body>')
  .replaceAll('./mark.svg', logo)
await writeFile('dist/TwinPark.html', html)
console.log('Created dist/TwinPark.html')
