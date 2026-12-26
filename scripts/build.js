import { build } from 'esbuild'
import {
  readFileSync as read,
  mkdirSync,
  writeFileSync,
  copyFileSync,
} from 'node:fs'
import { gzipSync } from 'node:zlib'
mkdirSync('dist/server', { recursive: true })
mkdirSync('dist/.openai', { recursive: true })
copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json')
const assets = {}
function file(url, type, path, binary = false) {
  assets[url] = [type, read(path, binary ? 'base64' : 'utf8'), binary]
}
const js = 'application/javascript'
file('/', 'text/html; charset=utf-8', 'src/index.html')
file('/style.css', 'text/css', 'src/style.css')
for (const name of ['logo', 'scan'])
  file('/' + name + '.svg', 'image/svg+xml', 'src/' + name + '.svg')
file(
  '/font.woff2',
  'font/woff2',
  'node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
  true,
)
file('/tesseract.js', js, 'node_modules/tesseract.js/dist/tesseract.min.js')
file('/ocr.js', js, 'node_modules/tesseract.js/dist/worker.min.js')
file(
  '/core.js',
  js,
  'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
)
file(
  '/eng.traineddata.gz',
  'application/octet-stream',
  'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  true,
)
assets['/licenses.txt'] = [
  'text/plain; charset=utf-8',
  [
    'tesseract.js/LICENSE.md',
    'tesseract.js-core/LICENSE',
    '@fontsource-variable/plus-jakarta-sans/LICENSE',
  ]
    .map((name) => name + '\n' + read('node_modules/' + name, 'utf8'))
    .join('\n'),
]
const bundle = await build({
  entryPoints: ['src/app.js'],
  format: 'esm',
  bundle: true,
  write: false,
})
assets['/app.js'] = [js, bundle.outputFiles[0].text]
writeFileSync('dist/assets.json', JSON.stringify(assets))
await build({
  entryPoints: ['src/worker.js'],
  bundle: true,
  format: 'esm',
  outfile: 'dist/server/index.js',
})
console.log(
  'Worker size (gzip):',
  gzipSync(read('dist/server/index.js')).length,
)
