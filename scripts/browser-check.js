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
    await page
      .locator('#pick')
      .setInputFiles({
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
    await page.click('#check')
    assert.deepEqual(await page.locator('#outcome strong').allTextContents(), [
      'Line 1 · 6/6 · Possible jackpot',
      'Line 2 · 3/6 · Possible Category IV prize',
      'Line 3 · 0/6 · No prize',
    ])
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    await page.click('#rotate')
    await page.click('#clear')
    assert.equal(await page.locator('#lines input').count(), 6)
    assert(await page.isHidden('#outcome'))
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
} finally {
  await browser.close()
  server.close()
}
