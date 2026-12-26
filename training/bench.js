import { loadImage, createCanvas } from '@napi-rs/canvas'
import { detectRows, outlinedUltra } from '../src/vision.js'
for (const file of process.argv.slice(2)) {
  const img = await loadImage(file)
  const ctx = createCanvas(img.width, img.height).getContext('2d')
  ctx.drawImage(img, 0, 0)
  console.time(file)
  const d = ctx.getImageData(0, 0, img.width, img.height),
    rows = detectRows(d)
  console.log(rows, outlinedUltra(d, rows[0]))
  console.timeEnd(file)
}
