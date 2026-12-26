// Map a bounded glyph to a 12x16 binary feature grid using subpixel samples.
export function features(ink, w, h) {
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (ink[y * w + x]) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
  if (x1 - x0 < 1 || y1 - y0 < 4) return null
  const f = new Float32Array(192)
  for (let v = 0; v < 48; v++) {
    const y = y0 + Math.floor(((v + 0.5) * (y1 - y0 + 1)) / 48)
    for (let u = 0; u < 36; u++) {
      const x = x0 + Math.floor(((u + 0.5) * (x1 - x0 + 1)) / 36)
      if (ink[y * w + x]) f[Math.floor(v / 3) * 12 + Math.floor(u / 3)] += 1 / 9
    }
  }
  return f
}
