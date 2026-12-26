import { readTicket } from './lotto.js'
const $ = (id) => document.getElementById(id)
function prepare(image) {
  const canvas = document.createElement('canvas')
  const factor = Math.min(2, 2400 / Math.max(image.width, image.height))
  canvas.width = image.width * factor
  canvas.height = image.height * factor
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.filter = 'grayscale(1) contrast(1.35)'
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}
export function setupScanner({ start, load }) {
  let generation = 0,
    active
  const video = document.querySelector('video')
  const status = (msg) => ($('readStatus').textContent = msg)
  function release() {
    generation++
    active?.terminate()
    active = null
    start(false)
  }
  $('clear').onclick = () => {
    release()
    $('scanned').hidden = true
    $('scanner').hidden = false
    $('divider').textContent = 'or enter manually'
    $('thumb').removeAttribute('src')
    load(null)
  }
  async function scan(file) {
    if (!file) return
    const id = ++generation
    $('scanned').hidden = false
    $('scanner').hidden = true
    $('divider').textContent = 'Review your ticket'
    $('readHint').textContent =
      'Keep this tab open. First scan may take a moment.'
    status('Loading scanner…')
    start(true)
    const timer = setTimeout(() => {
      if (generation !== id) return
      release()
      status('Scan timed out')
      $('readHint').textContent = 'Try another photo or enter the ticket below.'
    }, 60000)
    try {
      if (file.size > 25000000) throw Error('Large image')
      const image = await createImageBitmap(file)
      if (id !== generation) {
        image.close()
        return
      }
      const canvas = prepare(image)
      image.close()
      $('thumb').src = canvas.toDataURL('image/jpeg', 0.78)
      const worker = await window.Tesseract.createWorker('eng', 1, {
        workerPath: '/ocr.js',
        corePath: '/core.js',
        langPath: location.origin,
        workerBlobURL: false,
        logger: ({ status: phase, progress }) => {
          if (id === generation && phase === 'recognizing text')
            status('Reading ticket… ' + Math.round(progress * 100) + '%')
        },
      })
      if (id !== generation) {
        worker.terminate()
        return
      }
      active = worker
      await worker.setParameters({ tessedit_pageseg_mode: '6' })
      const { data } = await worker.recognize(canvas)
      let ticket = readTicket(data.text)
      if (!ticket.lines.length && generation === id) {
        await worker.setParameters({ tessedit_pageseg_mode: '11' })
        const second = readTicket((await worker.recognize(canvas)).data.text)
        if (second.lines.length)
          ticket = {
            ...second,
            game: second.game || ticket.game,
            date: second.date || ticket.date,
          }
      }
      if (id !== generation) return
      load(ticket)
      const count = ticket.lines.length
      status(
        count
          ? count + ' line' + (count === 1 ? '' : 's') + ' found'
          : 'No complete lines found',
      )
      $('readHint').textContent = count
        ? 'Confirm the game, draw date and every number. Add any missed lines.'
        : 'Try a closer photo or type your numbers below.'
    } catch {
      if (generation === id) {
        status('Couldn’t read this image')
        $('readHint').textContent =
          'Try a clear JPG or PNG under 25 MB, or type your numbers below.'
      }
    } finally {
      clearTimeout(timer)
      if (id === generation) release()
    }
  }
  for (const input of [$('pick'), $('take')])
    input.onchange = () => {
      scan(input.files[0])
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
