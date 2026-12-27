import encoded from './digits.js'
import { features } from './features.js'
import { validLine } from './lotto.js'
const weights = new Float32Array(
  Uint8Array.from(atob(encoded), (s) => s.charCodeAt(0)).buffer,
)

function predict(f) {
  if (!f) return { digit: null, score: 0 }
  let index = 0
  for (const size of [64, 32, 10]) {
    const next = new Float32Array(size)
    for (const x of f)
      for (let j = 0; j < size; j++) next[j] += x * weights[index++]
    for (let j = 0; j < size; j++) {
      next[j] += weights[index++]
      if (size !== 10) next[j] = Math.max(0, next[j])
    }
    f = next
  }
  const max = Math.max(...f)
  return {
    digit: f.indexOf(max),
    score: 1 / f.reduce((s, v) => s + Math.exp(v - max), 0),
  }
}

// A bright colour channel suppresses the pink security print. Measure local
// paper brightness with a summed-area table, including shadowed regions.
export function adaptive({ width: w, height: h, data }, fraction = 0.76) {
  const stride = w + 1,
    sum = new Uint32Array(stride * (h + 1)),
    mask = new Uint8Array(w * h)
  const r = Math.max(10, Math.round(w / 40))
  for (let y = 0; y < h; y++) {
    let s = 0
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      s += mask[i] = Math.max(data[4 * i], data[4 * i + 1], data[4 * i + 2])
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + s
    }
  }
  for (let y = 0; y < h; y++) {
    const t = Math.max(0, y - r),
      b = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - r),
        a = Math.min(w, x + r + 1)
      const local =
        sum[b * stride + a] -
        sum[t * stride + a] -
        sum[b * stride + l] +
        sum[t * stride + l]
      mask[y * w + x] =
        mask[y * w + x] + 4 < (fraction * local) / ((a - l) * (b - t)) ? 1 : 0
    }
  }
  return mask
}
export function components(mask, w, h) {
  const found = [],
    todo = new Int32Array(mask.length),
    seen = mask.slice()
  const min = Math.max(6, w / 200)
  for (let i = 0; i < mask.length; i++) {
    if (!seen[i]) continue
    let l = w,
      r = 0,
      t = h,
      b = 0,
      n = 1,
      count = 0
    todo[0] = i
    seen[i] = 0
    while (n) {
      const p = todo[--n],
        x = p % w,
        y = Math.floor(p / w)
      l = Math.min(x, l)
      r = Math.max(x, r)
      t = Math.min(y, t)
      b = Math.max(y, b)
      count++
      for (let yy = Math.max(y - 1, 0); yy <= Math.min(h - 1, y + 1); yy++)
        for (let xx = Math.max(x - 1, 0); xx <= Math.min(w - 1, x + 1); xx++) {
          const m = yy * w + xx
          if (seen[m]) {
            seen[m] = 0
            todo[n++] = m
          }
        }
    }
    const H = b - t + 1,
      W = r - l + 1
    if (
      H >= min &&
      H <= w / 6 &&
      W >= H * 0.16 &&
      W <= H * 2.9 &&
      count > W * H * 0.15 &&
      count < W * H * 0.96
    )
      found.push({ l, t, r, b, x: (l + r) / 2, y: (t + b) / 2, w: W, h: H })
  }
  return found.sort((a, b) => a.x - b.x)
}
export function pairCandidates(components) {
  const pairs = []
  for (let i = 0; i < components.length; i++) {
    const a = components[i]
    if (a.w >= a.h * 0.94) pairs.push({ ...a, parts: [a] })
    for (let j = i + 1; j < components.length; j++) {
      const b = components[j]
      if (b.x - a.x > a.h * 1.9) break
      if (
        Math.abs(b.y - a.y) > a.h * 0.38 ||
        Math.abs(a.h - b.h) > a.h * 0.34 ||
        // Two narrow 1s on thermal paper leave a full character gap.
        b.l - a.r > a.h * (Math.max(a.w, b.w) < a.h * 0.72 ? 1.04 : 0.69) ||
        b.l < a.r - a.w * 0.28 ||
        a.w > 1.45 * a.h ||
        b.w > 1.45 * b.h
      )
        continue
      const w = b.r - a.l + 1,
        h = (a.h + b.h) / 2
      if (w > 0.66 * h && w < 3 * h)
        pairs.push({
          // Character centres keep 01, 11 and 17 on the same pitch as 88.
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          w: Math.max(w, (b.x - a.x) * 1.68),
          h,
          parts: [a, b],
        })
    }
  }
  return pairs.sort((a, b) => a.x - b.x)
}
// Look for a regular baseline of six two-digit groups, allowing slight
// perspective changes and tilt. Longer serial-number rows are rejected.
export function findRows(pairs) {
  const rows = []
  for (let i = 0; i < pairs.length; i++) {
    const a = pairs[i]
    for (let j = i + 1; j < pairs.length; j++) {
      const b = pairs[j],
        step = b.x - a.x,
        dy = b.y - a.y
      if (step > a.w * 2.5) break
      if (
        step < a.w * 1.16 ||
        Math.abs(dy) > step * 0.4 ||
        Math.abs(a.h - b.h) > a.h * 0.3 ||
        Math.abs(a.w - b.w) > a.w * 0.3
      )
        continue
      const line = [a, b]
      let pos = j + 1
      for (let k = 2; k <= 6; k++) {
        const prev = line.at(-1)
        const x = prev.x + (prev.x - a.x) / (k - 1),
          y = prev.y + (prev.y - a.y) / (k - 1)
        let best = null,
          dist = 1
        for (; pos < pairs.length && pairs[pos].x < x - step * 0.21; pos++);
        for (
          let z = pos;
          z < pairs.length && pairs[z].x <= x + step * 0.21;
          z++
        ) {
          const p = pairs[z]
          const d = Math.hypot(
            (p.x - x) / (0.21 * step),
            (p.y - y) / (0.46 * a.h),
            (p.h - a.h) / (0.4 * a.h),
            (p.w - a.w) / (0.44 * a.w),
          )
          if (d < dist) {
            best = p
            dist = d
          }
        }
        if (!best && k >= 2 && k < 5 && !line.some((p) => p.inferred)) {
          // A broken glyph may split into several blobs. Use the established pitch
          // to sample its ink; still require five independently located groups.
          const w = Math.round((a.w + b.w) / 2),
            h = Math.round(a.h)
          const l = Math.round(x - w / 2),
            t = Math.round(y - h / 2)
          best = {
            x,
            y,
            w,
            h,
            inferred: true,
            parts: [{ x, y, l, t, r: l + w - 1, b: t + h - 1, w, h }],
          }
        }
        if (!best) break
        line.push(best)
      }
      if (
        line.length === 6 &&
        !pairs.some(
          (p) =>
            Math.abs(p.x - a.x + step) < 0.15 * step &&
            Math.abs(p.y - a.y + dy) < a.h * 0.33 &&
            Math.abs(p.w - a.w) < a.w * 0.23 &&
            Math.abs(p.h - a.h) < a.h * 0.23,
        )
      )
        rows.push(line)
    }
  }
  return rows
}
export function readPair(pair, mask, width) {
  function glyph({ l, t, r, b }) {
    const w = r - l + 1,
      h = b - t + 1,
      pixels = new Uint8Array(w * h)
    for (let y = t; y <= b; y++)
      pixels.set(mask.subarray(y * width + l, y * width + r + 1), (y - t) * w)
    return predict(features(pixels, w, h))
  }
  let parts = pair.parts
  if (parts.length === 1) {
    const o = parts[0]
    let split = 0,
      minimum = Infinity
    for (let x = Math.round(o.x - o.w * 0.12); x <= o.x + o.w * 0.12; x++) {
      let score = Math.abs(x - o.x) * 0.35
      for (let y = o.t; y <= o.b; y++) score += mask[y * width + x]
      if (score < minimum) {
        minimum = score
        split = x
      }
    }
    parts = [
      { ...o, r: split },
      { ...o, l: split + 1 },
    ]
  }
  const [a, b] = parts.map(glyph)
  return { value: a.digit * 10 + b.digit, score: Math.min(a.score, b.score) }
}
function isolated(row, mask, w, h) {
  const step = (row[5].x - row[0].x) / 5
  if (row[0].x < step * 0.3 || row[5].x > w - step * 0.3) return false
  // Long serials can look like pairs too. Require clear inter-pair gutters.
  let clear = 0
  for (let i = 1; i < 6; i++) {
    const x = (row[i - 1].x + row[i].x) / 2,
      y = (row[i - 1].y + row[i].y) / 2
    const radius = Math.max(1, Math.floor(step * 0.06))
    let dots = 0,
      total = 0
    for (let dy = -Math.floor(row[i].h * 0.38); dy <= row[i].h * 0.38; dy++)
      for (let dx = -radius; dx <= radius; dx++) {
        dots += mask[Math.round(y + dy) * w + Math.round(x + dx)] || 0
        total++
      }
    if (dots / total < 0.1) clear++
  }
  return (
    clear >= 4 && row.every((p) => p.y >= p.h / 2 - 1 && p.y < h - p.h / 2 + 1)
  )
}
export function detectRows(image) {
  const { width: w, height: h } = image
  const candidates = []
  for (const level of [0.71, 0.84, 0.58]) {
    const mask = adaptive(image, level)
    const clusters = components(mask, w, h)
    if (clusters.length > 2300) continue
    const pairs = pairCandidates(clusters)
    if (pairs.length > 3000) continue
    for (const row of findRows(pairs).slice(0, 40)) {
      if (!isolated(row, mask, w, h)) continue
      const results = row.map((p) => readPair(p, mask, w))
      const numbers = results.map((p) => p.value)
      const hits = results.filter((p) => p.score > 0.72).length
      if (hits < 4 || !validLine(58, numbers)) continue
      const score = results.reduce((s, r) => s + r.score, 0) / 6
      const mid = (row[0].y + row[5].y) / 2
      const prev = candidates.find((r) => Math.abs(r.y - mid) < row[0].h * 0.65)
      if (prev && prev.score >= score) continue
      const angle = Math.atan2(row[5].y - row[0].y, row[5].x - row[0].x)
      const data = { numbers, score, y: mid, angle, height: row[0].h }
      if (prev) Object.assign(prev, data)
      else candidates.push(data)
    }
  }
  return candidates.sort((a, b) => a.y - b.y)
}

// Ultra's thermal mark is a wide, outlined five-letter word above a dark
// LOTTO band. Use this only as a suggestion when text OCR misses the logo.
export function outlinedUltra(image, firstRow) {
  const { width: w, height: h } = image
  if (!firstRow) return false
  const ink = adaptive(image, 0.7)
  const blocks = components(ink, w, h)
  for (const p of blocks) {
    if (
      p.y > firstRow.y ||
      p.y < firstRow.y - h * 0.45 ||
      p.w < w * 0.1 ||
      p.w / p.h < 1.95 ||
      p.w / p.h > 2.88 ||
      Math.abs(p.x - w / 2) > w * 0.24
    )
      continue
    function density(y0, y1) {
      let sum = 0,
        total = 0
      for (let y = Math.round(p.t + y0 * p.h); y < p.t + y1 * p.h; y++)
        for (let x = p.l; x <= p.r; x++) {
          total++
          sum += ink[y * w + x]
        }
      return sum / total
    }
    if (
      density(0.1, 0.42) < 0.5 &&
      density(0.58, 0.91) > 0.54 &&
      density(0.48, 0.59) > 0.3 &&
      density(0, 0.08) > 0.16
    )
      return true
  }
  return false
}
