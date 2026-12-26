import { adaptive, detectRows, outlinedUltra } from './vision.js'
import { readTicket, validLine } from './lotto.js'

export async function decode(file) {
  try {
    return await createImageBitmap(file)
  } catch (error) {
    if (!/hei[cf]/i.test(file.type + ' ' + file.name)) throw error
    const path = window.embedded
      ? 'data:text/javascript;base64,' + window.embedded['heic.js']
      : './heic.js'
    const { heicTo } = await import(path)
    return heicTo({ blob: file, type: 'bitmap' })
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
      corePath: './core.js',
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
export async function recognize(canvas, signal, progress) {
  const { width, height } = canvas
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height)
  const candidates = detectRows(pixels)
  const ultra = outlinedUltra(pixels, candidates[0])
  const mask = adaptive(pixels, 0.7)
  const clean = scaled(canvas)
  for (let i = 0; i < mask.length; i++)
    pixels.data.fill(mask[i] ? 0 : 255, i * 4, i * 4 + 3)
  clean.getContext('2d').putImageData(pixels, 0, 0)
  const ticket = { game: null, date: '', lines: [] }
  let worker,
    system = false
  const urls = []
  const stop = () => worker?.terminate()
  signal.addEventListener('abort', stop)
  try {
    progress(
      candidates.length
        ? 'Reading game and draw date…'
        : 'Looking for number rows…',
    )
    worker = await window.Tesseract.createWorker('eng', 1, {
      ...localWorker(urls),
      workerBlobURL: false,
    })
    signal.throwIfAborted()
    for (const [page, mode] of [
      [clean, '6'],
      [canvas, '11'],
      [scaled(clean, 2600, 2), '11'],
    ]) {
      await worker.setParameters({ tessedit_pageseg_mode: mode })
      const { data } = await worker.recognize(page)
      signal.throwIfAborted()
      if (/\b(?:SYS(?:TEM)?\s*:?\s*(?:[789]|1[0-2]|5R)|5R)\b/i.test(data.text))
        system = true
      const parsed = readTicket(data.text)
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
    ticket.reduced = true
  } finally {
    signal.removeEventListener('abort', stop)
    stop()
    urls.forEach((u) => URL.revokeObjectURL(u))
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
  if (rows.length && rows.length >= ticket.lines.length) {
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
