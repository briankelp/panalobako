// Only synthetic font samples. No photos or real user data in training.
import { createCanvas } from '@napi-rs/canvas'
import { features } from '../src/features.js'
import { writeFileSync } from 'node:fs'
let seed = 3487
const rand = () =>
  (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const families = [
  'DejaVu Sans Mono',
  'Liberation Sans',
  'Nimbus Sans',
  'DejaVu Sans',
  'Liberation Mono',
  'Noto Sans',
  'Nimbus Mono PS',
  'Noto Mono',
  'Courier',
  'Arial',
]
const c = createCanvas(72, 72),
  ctx = c.getContext('2d')
const data = []
for (let i = 0; i < 32000; i++) {
  const n = i % 10
  const size = 11 + Math.floor(rand() * 37)
  ctx.resetTransform()
  ctx.clearRect(0, 0, 72, 72)
  ctx.font =
    (rand() > 0.34 ? 'bold ' : '') +
    size +
    'px "' +
    families[Math.floor(rand() * families.length)] +
    '"'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.translate(36 + rand(), 36 + rand())
  ctx.transform(
    0.8 + rand() * 0.65,
    rand() * 0.16 - 0.08,
    rand() * 0.33 - 0.165,
    1,
    0,
    0,
  )
  ctx.fillText(String(n), 0, 0)
  if (rand() < 0.45) {
    ctx.lineWidth = rand() * size * 0.048
    ctx.strokeText(String(n), 0, 0)
  }
  const pixels = ctx.getImageData(0, 0, 72, 72).data
  const mask = new Uint8Array(72 * 72)
  const threshold = 40 + rand() * 155
  for (let j = 0; j < mask.length; j++)
    if (pixels[j * 4 + 3] > threshold && rand() > 0.018) mask[j] = 1
  const f = features(mask, 72, 72)
  if (f) data.push(Buffer.from([n, ...f.map((x) => Math.round(x * 255))]))
}
writeFileSync('samples.bin', Buffer.concat(data))
