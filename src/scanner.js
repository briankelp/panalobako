import { decode, scaled, recognize } from './recognize.js'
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
    controller?.abort()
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
    $('divider').textContent = 'or enter manually'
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
  async function scan(file) {
    if (!file && !original) return
    release()
    const id = generation
    controller = new AbortController()
    const { signal } = controller
    $('scanned').hidden = false
    $('scanner').hidden = true
    $('divider').textContent = 'Review your ticket'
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
        const image = await decode(file)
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
            (ticket.reduced ? 'Text reader unavailable. ' : '') +
            'Check the game, draw date and every digit before comparing.'
          : 'Drag across the six numbers and tap Scan crop, or type them below.'
    } catch (error) {
      if (id === generation) {
        status('Couldn’t open this photo')
        $('readHint').textContent =
          'Try a JPG, HEIC or PNG under 30 MB, or enter your ticket below.'
      }
    } finally {
      clearTimeout(timer)
      if (id === generation) release()
    }
  }
  for (const input of [$('pick'), $('take')])
    input.onchange = () => {
      if (input.files[0]) scan(input.files[0])
      input.value = ''
    }
  $('upload').onclick = () => $('pick').click()
  const zone = $('scanner')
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
    if (
      !navigator.mediaDevices?.getUserMedia ||
      matchMedia('(pointer:coarse)').matches
    )
      return $('take').click()
    $('camera').disabled = true
    try {
      video.srcObject = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      })
      $('live').showModal()
    } catch {
      $('take').click()
    } finally {
      $('camera').disabled = false
    }
  }
  video.onloadedmetadata = () => ($('snap').disabled = false)
  $('live').onclose = () => {
    video.srcObject?.getTracks().forEach((t) => t.stop())
    video.srcObject = null
    $('snap').disabled = true
  }
  $('snap').onclick = () => {
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    $('live').close()
    canvas.toBlob(scan, 'image/jpeg', 0.95)
  }
}
