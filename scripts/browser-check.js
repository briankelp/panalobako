// Browser checks use only the synthetic ticket in the repository.
import { chromium } from 'playwright'
import { server } from './dev.js'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
})
try {
  for (const offline of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: offline ? 390 : 1280, height: 900 },
    })
    const errors = [],
      requests = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (r.url().startsWith('http')) requests.push(r)
    })
    const base = 'http://127.0.0.1:' + server.address().port + '/'
    await page.goto(base + (offline ? 'PanaloBaKo.html' : ''))
    if (offline) await page.context().setOffline(true)
    await page.waitForSelector('.draw')
    await page.click('#history')
    await page.selectOption('#filterGame', '42')
    await page.fill('#filterDate', '2026-12-24')
    assert.equal(await page.locator('.draw').count(), 1)
    assert.match(await page.innerText('.draw .prize'), /₱/)
    await page.click('.draw')
    assert.equal(await page.inputValue('#date'), '2026-12-24')
    assert(await page.isVisible('#ticket'))
    await page.click('#clear')
    await page.click('#history')
    await page.click('#theme')
    assert.equal(await page.getAttribute('#theme', 'aria-pressed'), 'true')
    await page.click('#enter')
    assert(await page.isVisible('#game'))
    await page.click('#clear')
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    assert(
      !requests.some((r) =>
        /tesseract\.js|ocr\.js|core\.js|heic\.js|simd\.js|traineddata/.test(
          r.url(),
        ),
      ),
    )
    await page.locator('#pick').setInputFiles({
      name: 'sample.png',
      mimeType: 'image/png',
      buffer: readFileSync('test/sample.png'),
    })
    await page.waitForFunction(
      () =>
        document
          .querySelector('#readStatus')
          .textContent.includes('lines found'),
      null,
      { timeout: 35000 },
    )
    assert.equal(await page.inputValue('#game'), '42')
    assert.equal(await page.inputValue('#date'), '2026-12-24')
    assert(await page.isVisible('#outcome'))
    assert.deepEqual(await page.locator('#outcome strong').allTextContents(), [
      'Line A · 6/6 · Possible jackpot',
      'Line B · 3/6 · Possible Category IV prize',
      'Line C · 0/6 · No prize',
    ])
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    await page.click('#edit')
    assert(await page.isVisible('#ticket'))
    await page.click('#check')
    assert.equal(await page.locator('#outcome mark').count(), 9)
    await page.click('#rotate')
    await page.click('#clear')
    assert.equal(await page.locator('#lines input').count(), 6)
    assert(await page.isHidden('#outcome'))
    if (!offline) {
      // Feed a tilted three-line ticket to the actual camera preview.
      await page.evaluate(
        async (base) => {
          const img = new Image()
          img.src = 'data:image/png;base64,' + base
          await img.decode()
          const canvas = document.createElement('canvas')
          canvas.width = img.width + 40
          canvas.height = img.height + 80
          const ctx = canvas.getContext('2d')
          ctx.translate(canvas.width / 2, canvas.height / 2)
          ctx.rotate((10 * Math.PI) / 180)
          navigator.mediaDevices.getUserMedia = async () => {
            const stream = canvas.captureStream(8)
            const interval = setInterval(() => {
              if (!stream.active) return clearInterval(interval)
              ctx.fillStyle = 'white'
              ctx.fillRect(-1000, -1000, 2000, 2000)
              ctx.drawImage(img, -img.width / 2, -img.height / 2)
            }, 125)
            window.cameraStream = stream
            return stream
          }
        },
        readFileSync('test/sample.png', 'base64'),
      )
      await page.click('#camera')
      await page.waitForSelector('#outcome', { timeout: 15000 })
      assert.equal(await page.evaluate(() => window.cameraStream.active), false)
      assert.equal(await page.inputValue('#date'), '2026-12-24')
      assert.equal(await page.locator('#outcome mark').count(), 9)
      assert.equal(await page.locator('#outcome strong').count(), 3)
      await page.click('#clear')
      assert.equal(
        requests.filter((r) => r.url().endsWith('/ocr.js')).length,
        1,
      )
    }
    assert.deepEqual(errors, [])
    assert(
      requests.every((r) => r.method() === 'GET' && r.url().startsWith(base)),
    )
    if (offline) assert.equal(requests.length, 1)
    await page.close()
    console.log(
      offline ? 'Standalone, network disabled' : 'Desktop static site',
      'passed',
    )
  }
  // Stage a publication after a complete ticket was scanned, without using
  // any real ticket images or external services.
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } })
  const archive = JSON.parse(readFileSync('src/snapshot.json', 'utf8'))
  let through = '2026-12-23'
  await page.clock.setFixedTime(new Date('2026-12-23T14:00Z'))
  await page.route('**/results.json*', (route) =>
    route.fulfill({ json: archive.filter((r) => r.date <= through) }),
  )
  await page.goto('http://127.0.0.1:' + server.address().port + '/')
  await page.waitForFunction(() => !document.getElementById('refresh').disabled)
  await page.clock.setFixedTime(new Date('2026-12-24T14:00Z'))
  await page.click('#refresh')
  await page.waitForSelector('#pending')
  await page
    .locator('#pick')
    .setInputFiles({
      name: 'sample.png',
      mimeType: 'image/png',
      buffer: readFileSync('test/sample.png'),
    })
  await page.waitForSelector('#retry')
  assert(await page.isHidden('#outcome'))
  assert.equal(await page.locator('#lines .play').count(), 3)
  through = '2026-12-24'
  await page.clock.setFixedTime(new Date('2026-12-24T14:06Z'))
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  )
  await page.waitForSelector('#outcome')
  assert.equal(await page.locator('#outcome strong').count(), 3)
  assert.equal(await page.locator('#outcome mark').count(), 9)
  assert(await page.isHidden('#pending'))
  await page.click('#clear')
  await page.click('#enter')
  await page
    .locator('#lines input')
    .first()
    .evaluate((el) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData(
        'text',
        'A: 02 11 18 23 33 41 LP\nB: 04 16 28 29 39 40 LP',
      )
      el.dispatchEvent(
        new ClipboardEvent('paste', {
          clipboardData,
          bubbles: true,
          cancelable: true,
        }),
      )
    })
  await page.click('#check')
  assert.equal(await page.locator('#outcome strong').count(), 2)
  await page.close()
  console.log('Delayed publication and multiline paste passed')
} finally {
  await browser.close()
  server.close()
}
