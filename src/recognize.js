import { adaptive, detectRows, outlinedUltra } from './vision.js'
import { readTicket, validLine } from './lotto.js'

export async function decode(file, signal) {
  try {
    return await createImageBitmap(file)
  } catch (error) {
    if (!/hei[cf]/i.test(file.type + ' ' + file.name)) throw error
    const inline =
      window.embedded &&
      URL.createObjectURL(
        new Blob([atob(window.embedded['heic.js'])], {
          type: 'application/javascript',
        }),
      )
    const worker = new Worker(inline || './heic.js', { type: 'module' })
    try {
      return await new Promise((resolve, reject) => {
        signal.throwIfAborted()
        signal.addEventListener('abort', () => reject(signal.reason), {
          once: true,
        })
        worker.onmessage = ({ data }) => (data ? resolve(data) : reject(error))
        worker.onerror = () => reject(error)
        worker.postMessage(file)
      })
    } finally {
      worker.terminate()
      if (inline) URL.revokeObjectURL(inline)
    }
  }
}
export function scaled(image, longest = 1650, upscale = 1) {
  const canvas = document.createElement('canvas')
  const ratio = Math.min(upscale, longest / Math.max(image.width, image.height))
  canvas.width = Math.max(1, Math.round(image.width * ratio))
  canvas.height = Math.max(1, Math.round(image.height * ratio))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}
function localWorker(urls) {
  if (!window.embedded)
    return {
      workerPath: './ocr.js',
      corePath: WebAssembly.validate(
        new Uint8Array([
          0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10,
          10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
        ]),
      )
        ? './simd.js'
        : './core.js',
      langPath: new URL('.', location.href).href,
    }
  const file = window.embedded
  function blob(code) {
    const url = URL.createObjectURL(
      new Blob([code], { type: 'application/javascript' }),
    )
    urls.push(url)
    return url
  }
  const prefix =
    'self.fetch=async()=>new Response(Uint8Array.from(atob("' +
    file['eng.traineddata.gz'] +
    '"),s=>s.charCodeAt(0)));\n'
  return {
    workerPath: blob(prefix + atob(file['ocr.js'])),
    corePath: blob(atob(file['core.js'])) + '#.js',
    langPath: 'https://offline.invalid',
  }
}
// Keep one engine warm across corrections and consecutive tickets.
// Abort, worker errors and an idle page all release its memory.
let engine, idle
function dispose(entry) {
  if (!entry || engine !== entry) return
  clearTimeout(idle)
  engine = null
  entry.worker?.terminate()
  entry.urls.forEach((url) => URL.revokeObjectURL(url))
}
async function textReader() {
  if (!window.Tesseract) {
    const script = document.createElement('script')
    script.src = './tesseract.js'
    await new Promise((resolve, reject) => {
      script.onload = resolve
      script.onerror = reject
      document.head.append(script)
    })
  }
  return window.Tesseract
}
export function warmUp() {
  if (engine) {
    clearTimeout(idle)
    return engine
  }
  const entry = (engine = { urls: [] })
  entry.ready = textReader()
    .then((reader) =>
      reader.createWorker('eng', 1, {
        ...localWorker(entry.urls),
        workerBlobURL: false,
        errorHandler: () => dispose(entry),
      }),
    )
    .then((worker) => {
      if (engine !== entry) {
        worker.terminate()
        return null
      }
      entry.worker = worker
      return worker
    })
    .catch(() => {
      dispose(entry)
      return null
    })
  return entry
}
export function releaseReader() {
  dispose(engine)
}
export async function recognize(canvas, signal, progress) {
  // Estimate the print angle from the detected six-pair baselines. Leave
  // straight receipts alone and keep the corners when levelling a tilted one.
  let pixels = canvas
    .getContext('2d')
    .getImageData(0, 0, canvas.width, canvas.height)
  let candidates = detectRows(pixels)
  const angles = candidates.map((row) => row.angle).sort((a, b) => a - b)
  const angle = angles[Math.floor(angles.length / 2)]
  if (Math.abs(angle) > 0.036) {
    const level = document.createElement('canvas')
    const w = canvas.width,
      h = canvas.height,
      c = Math.cos(angle),
      s = Math.abs(Math.sin(angle))
    level.width = Math.ceil(w * c + h * s)
    level.height = Math.ceil(h * c + w * s)
    const ctx = level.getContext('2d', { willReadFrequently: true })
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, level.width, level.height)
    ctx.translate(level.width / 2, level.height / 2)
    ctx.rotate(-angle)
    ctx.drawImage(canvas, -w / 2, -h / 2)
    const straight = ctx.getImageData(0, 0, level.width, level.height)
    const rows = detectRows(straight)
    if (rows.length >= candidates.length) {
      pixels = straight
      candidates = rows
      canvas = level
    }
  }
  const ultra = outlinedUltra(pixels, candidates[0])
  const mask = adaptive(pixels, 0.7)
  const clean = document.createElement('canvas')
  clean.width = canvas.width
  clean.height = canvas.height
  for (let i = 0; i < mask.length; i++)
    pixels.data.fill(mask[i] ? 0 : 255, i * 4, i * 4 + 3)
  clean.getContext('2d').putImageData(pixels, 0, 0)
  const ticket = { game: null, date: '', lines: [] }
  let worker,
    system = false
  const entry = warmUp()
  const stop = () => dispose(entry)
  signal.addEventListener('abort', stop)
  try {
    progress(
      candidates.length
        ? 'Reading game and draw date…'
        : 'Looking for number rows…',
    )
    worker = await entry.ready
    if (!worker) throw Error('OCR unavailable')
    signal.throwIfAborted()
    for (const [page, mode] of [
      [clean, '6'],
      [canvas, '11'],
      [null, '11'],
    ]) {
      await worker.setParameters({ tessedit_pageseg_mode: mode })
      const { data } = await worker.recognize(page || scaled(clean, 2600, 2))
      signal.throwIfAborted()
      if (/\b(?:SYS(?:TEM)?\s*:?\s*(?:[789]|1[0-2]|5R)|5R)\b/i.test(data.text))
        system = true
      const parsed = readTicket(data.text)
      if (
        (ticket.game && parsed.game && ticket.game !== parsed.game) ||
        (ticket.date && parsed.date && ticket.date !== parsed.date)
      )
        ticket.uncertain = true
      ticket.game ||= parsed.game
      ticket.date ||= parsed.date
      if (parsed.lines.length > ticket.lines.length) ticket.lines = parsed.lines
      if (
        (ticket.lines.length || candidates.length) &&
        (ticket.game || ultra) &&
        ticket.date
      )
        break
      if (mode === '11' && (ticket.lines.length || candidates.length)) break
    }
  } catch (error) {
    signal.throwIfAborted()
    stop()
    ticket.reduced = true
  } finally {
    signal.removeEventListener('abort', stop)
    if (engine === entry) idle = setTimeout(stop, 45000)
  }
  if (
    !ticket.game &&
    (ultra ||
      [...ticket.lines, ...candidates.map((c) => c.numbers)]
        .flat()
        .some((n) => n > 55))
  )
    ticket.game = 58
  if (system)
    return { game: ticket.game, date: ticket.date, lines: [], system: true }
  const rows = candidates.filter(
    (c) => c.score > 0.9 && validLine(ticket.game || 58, c.numbers),
  )
  if (
    rows.length &&
    ticket.lines.length &&
    rows.length !== ticket.lines.length
  ) {
    // A missing row shifts later indices. Don't blank correct digits just
    // because a second reader skipped the preceding line.
    const printed = rows.map((r) => r.numbers)
    const [short, long] =
      printed.length < ticket.lines.length
        ? [printed, ticket.lines]
        : [ticket.lines, printed]
    if (
      short.some((line) => !long.some((other) => other.join() === line.join()))
    )
      ticket.uncertain = true
    ticket.lines = long
  } else if (rows.length) {
    // Keep the two independent readings separate. Never fill in a digit
    // by comparing it to the winning combination.
    ticket.lines = rows.map((r, i) => {
      const other = ticket.lines[i]
      if (!other || other.join() === r.numbers.join()) return r.numbers
      ticket.disputed = true
      return r.numbers.map((n, j) => (n === other[j] ? n : null))
    })
  }
  return ticket
}
