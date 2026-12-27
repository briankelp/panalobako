import { detectRows } from './vision.js'
import {
  warmUp,
  releaseReader,
  decode,
  scaled,
  recognize,
} from './recognize.js'
const $ = (id) => document.getElementById(id)
export function setupScanner({ start, load }) {
  let generation = 0,
    controller,
    original,
    crop,
    anchor,
    previous = {}
  const video = document.querySelector('video'),
    thumb = $('thumb')
  const status = (msg) => ($('readStatus').textContent = msg)
  function resetCrop() {
    crop = null
    anchor = null
    $('selection').hidden = true
    $('rescan').textContent = 'Scan again'
  }
  function release() {
    generation++
    if (controller) {
      controller.abort()
      releaseReader()
    }
    controller = null
    start(false)
    $('rescan').disabled = $('rotate').disabled = false
  }
  $('clear').onclick = () => {
    release()
    resetCrop()
    previous = {}
    original = null
    thumb.width = thumb.height = 1
    $('scanned').hidden = $('editor').hidden = true
    $('scanner').hidden = false

    load(null)
  }
  function draw() {
    thumb.width = original.width
    thumb.height = original.height
    thumb.getContext('2d').drawImage(original, 0, 0)
    resetCrop()
  }
  $('rotate').onclick = () => {
    const result = document.createElement('canvas')
    result.width = original.height
    result.height = original.width
    const ctx = result.getContext('2d')
    ctx.translate(result.width, 0)
    ctx.rotate(Math.PI / 2)
    ctx.drawImage(original, 0, 0)
    original = result
    draw()
    status('Ready to scan again')
  }
  $('full').onclick = resetCrop
  function point(e) {
    const rect = thumb.getBoundingClientRect()
    const clamp = (x) => Math.max(0, Math.min(1, x))
    return [
      clamp((e.clientX - rect.left) / rect.width),
      clamp((e.clientY - rect.top) / rect.height),
    ]
  }
  thumb.onpointerdown = (e) => {
    if (!e.isPrimary) return
    resetCrop()
    thumb.setPointerCapture(e.pointerId)
    anchor = point(e)
  }
  thumb.onpointermove = (e) => {
    if (!anchor || !e.isPrimary) return
    const [x, y] = point(e)
    const [u, v] = anchor
    crop = {
      left: Math.min(x, u),
      top: Math.min(y, v),
      width: Math.abs(x - u),
      height: Math.abs(y - v),
    }
    $('selection').hidden = false
    for (const [key, value] of Object.entries(crop))
      $('selection').style[key] = value * 100 + '%'
  }
  thumb.onpointerup = () => {
    anchor = null
    if (!crop || crop.width < 0.08 || crop.height < 0.018) resetCrop()
    else $('rescan').textContent = 'Scan crop'
  }
  thumb.onpointercancel = resetCrop
  function region() {
    if (!crop) return scaled(original, 1152)
    const c = document.createElement('canvas')
    c.width = Math.round(crop.width * original.width)
    c.height = Math.round(crop.height * original.height)
    c.getContext('2d').drawImage(
      original,
      -crop.left * original.width,
      -crop.top * original.height,
    )
    return scaled(c, 1850, Math.min(3, Math.max(1, 950 / c.width)))
  }
  $('rescan').onclick = () => scan(null)
  $('next').onclick = () => {
    $('clear').click()
    $('camera').click()
  }
  async function scan(file) {
    if (!file && !original) return
    release()
    const id = generation
    controller = new AbortController()
    const { signal } = controller
    $('scanned').hidden = false
    $('scanner').hidden = true

    $('readHint').textContent = 'The scanner runs on this device.'
    status('Opening photo…')
    start(true)
    $('rescan').disabled = $('rotate').disabled = true
    const timer = setTimeout(() => {
      if (generation !== id) return
      release()
      status('Scan timed out')
      $('readHint').textContent = 'Crop around the numbers or enter them below.'
    }, 60000)
    try {
      if (file) {
        if (file.size > 30000000) throw Error('Large image')
        warmUp()
        const image = await decode(file, signal)
        if (id !== generation) {
          image.close()
          return
        }
        original = scaled(image, 2850)
        image.close()
        draw()
        $('editor').hidden = false
      }
      status('Finding number rows…')
      await new Promise((resolve) => setTimeout(resolve, 25))
      signal.throwIfAborted()
      const ticket = await recognize(region(), signal, status)
      signal.throwIfAborted()
      if (!file) {
        ticket.game ||= Number($('game').value) || previous.game
        ticket.date ||= $('date').value || previous.date
      }
      if (file || ticket.lines.length) {
        previous = ticket
        load(ticket)
      }
      const count = ticket.lines.length
      status(
        ticket.system
          ? 'System play detected'
          : count
            ? count + ' line' + (count === 1 ? '' : 's') + ' found'
            : 'Try a tighter crop',
      )
      $('readHint').textContent = ticket.system
        ? 'Only standard six-number lines are supported.'
        : count
          ? (ticket.disputed
              ? 'Two readings differ. Fill the blank boxes from the photo. '
              : '') +
            (ticket.incomplete && !ticket.disputed
              ? 'A line is incomplete. Fill the blank boxes from your ticket. '
              : ticket.uncertain && !ticket.disputed
                ? 'The readings differ. Check for missing or incorrect details. '
                : '') +
            (ticket.reduced ? 'Text reader unavailable. ' : '') +
            'Confirm every line, the game and the draw date against your ticket.'
          : 'Drag across the six numbers and tap Scan crop, or type them below.'
    } catch (error) {
      if (id === generation) {
        releaseReader()
        status('Couldn’t open this photo')
        $('readHint').textContent =
          'Try a JPG, HEIC or PNG under 30 MB, or enter your ticket below.'
      }
    } finally {
      clearTimeout(timer)
      if (id === generation) {
        controller = null
        release()
      }
    }
  }
  for (const input of [$('pick'), $('take')])
    input.onchange = () => {
      if (input.files[0]) scan(input.files[0])
      input.value = ''
    }
  $('upload').onclick = () => $('pick').click()
  const zone = $('scanner')
  document.addEventListener('paste', (e) => {
    const file = e.clipboardData.files?.[0]
    if (!zone.hidden && file?.type.startsWith('image/')) {
      e.preventDefault()
      scan(file)
    }
  })
  zone.ondragover = (e) => {
    e.preventDefault()
    zone.classList.add('drag')
  }
  zone.ondragleave = () => zone.classList.remove('drag')
  zone.ondrop = (e) => {
    e.preventDefault()
    zone.classList.remove('drag')
    scan(e.dataTransfer.files[0])
  }
  $('camera').onclick = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return $('take').click()
    $('camera').disabled = true
    try {
      video.srcObject = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      })
      if (zone.hidden || document.hidden) return closeCamera()
      $('live').showModal()
    } catch {
      closeCamera()
      $('take').click()
    } finally {
      $('camera').disabled = false
    }
  }
  // Sample only a small preview. Run full OCR once, on the final frame.
  let timer, last, stable
  const hint = $('guidance')
  const guidance = hint.textContent
  const frame = document.createElement('canvas')
  function inspect() {
    if (!video.srcObject || !$('live').open || video.readyState < 2) return
    const ratio = Math.min(
      1,
      640 / Math.max(video.videoWidth, video.videoHeight),
    )
    frame.width = Math.round(video.videoWidth * ratio)
    frame.height = Math.round(video.videoHeight * ratio)
    const ctx = frame.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(video, 0, 0, frame.width, frame.height)
    const rows = detectRows(
      ctx.getImageData(0, 0, frame.width, frame.height),
    ).filter((r) => r.score > 0.94)
    const key = rows.map((r) => r.numbers.join()).join('/')
    stable =
      key &&
      key === last?.key &&
      Math.abs(rows[0].y - last.y) < frame.height * 0.025
        ? stable + 1
        : 0
    last = { key, y: rows[0]?.y }
    hint.textContent = key ? 'Numbers found. Hold steady…' : guidance
    if (stable >= 2) $('snap').click()
  }
  video.onplaying = () => {
    clearInterval(timer)
    $('snap').disabled = false
    timer = setInterval(inspect, 500)
  }
  function closeCamera() {
    clearInterval(timer)
    last = null
    frame.width = frame.height = 1
    hint.textContent = guidance
    video.srcObject?.getTracks().forEach((t) => t.stop())
    video.srcObject = null
    $('snap').disabled = true
  }
  $('live').onclose = closeCamera
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && $('live').open) $('live').close()
  })
  window.addEventListener('pagehide', () => {
    closeCamera()
    releaseReader()
  })
  $('snap').onclick = () => {
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    $('live').close()
    closeCamera()
    canvas.toBlob(scan, 'image/jpeg', 0.97)
  }
}
