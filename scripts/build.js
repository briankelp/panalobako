import { build } from 'esbuild'
import {
  mkdirSync,
  readFileSync as read,
  writeFileSync as write,
  copyFileSync as copy,
} from 'node:fs'
mkdirSync('docs', { recursive: true })
const font =
  'node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2'
const files = {
  'style.css': 'src/style.css',
  'logo.svg': 'src/logo.svg',
  'scan.svg': 'src/scan.svg',
  'font.woff2': font,
  'tesseract.js': 'node_modules/tesseract.js/dist/tesseract.min.js',
  'ocr.js': 'node_modules/tesseract.js/dist/worker.min.js',
  'core.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
  'eng.traineddata.gz':
    'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  'simd.js': 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
}
for (const [name, path] of Object.entries(files)) copy(path, 'docs/' + name)
const licenses =
  [
    'tesseract.js/LICENSE.md',
    'tesseract.js-core/LICENSE',
    '@fontsource-variable/plus-jakarta-sans/LICENSE',
    '@discourse/heic/LICENSE',
  ]
    .map((n) => n + '\n' + read('node_modules/' + n, 'utf8'))
    .join('\n') +
  '\nHEIC decoder source: https://github.com/discourse/jSquash' +
  '\nlibheif: https://github.com/strukturag/libheif' +
  '\nlibde265: https://github.com/strukturag/libde265\n' +
  read('src/LGPL-2.1.txt', 'utf8')
write('docs/licenses.txt', licenses)
await build({
  entryPoints: ['src/heic-worker.js'],
  format: 'esm',
  bundle: true,
  minify: true,
  loader: { '.wasm': 'binary' },
  outfile: 'docs/heic.js',
})
await build({
  entryPoints: ['src/app.js'],
  format: 'iife',
  minify: true,
  bundle: true,
  outfile: 'docs/app.js',
})
let html = read('src/index.html', 'utf8')
write('docs/index.html', html)
write('docs/.nojekyll', '')
// An entirely self-contained download. Use blob URLs for worker scripts
// because file:// pages cannot load sibling scripts in a Web Worker.
const embedded = {}
for (const name of ['heic.js', 'ocr.js', 'core.js', 'eng.traineddata.gz'])
  embedded[name] = read('docs/' + name, 'base64')
const script = (code) =>
  '<script>' + code.replace(/<\/script/gi, '<\\/script') + '\n</script>'
const css = read('docs/style.css', 'utf8').replace(
  './font.woff2',
  'data:font/woff2;base64,' + read(font, 'base64'),
)
html = html
  .replace(
    '<link rel="stylesheet" href="./style.css" />',
    () => '<style>' + css + '</style>',
  )
  .replace('<script defer src="./app.js"></script>', '')
  .replace(
    '<!-- offline-scripts -->',
    () =>
      '<script id="offline-archive">window.offlineDraws=' +
      read('src/snapshot.json', 'utf8') +
      '</script>' +
      script('window.embedded=' + JSON.stringify(embedded)) +
      script(read('docs/tesseract.js', 'utf8')) +
      script(read('docs/app.js', 'utf8')),
  )
for (const name of ['logo', 'scan'])
  html = html.replaceAll(
    './' + name + '.svg',
    'data:image/svg+xml;base64,' + read('docs/' + name + '.svg', 'base64'),
  )
write(
  'docs/PanaloBaKo.html',
  html.replace(
    '</body>',
    () => '<pre hidden>' + licenses.replaceAll('<', '&lt;') + '</pre></body>',
  ),
)
copy('src/snapshot.json', 'docs/results.json')
