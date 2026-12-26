import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { readFileSync } from 'node:fs'

test('multiple lines, correction, unavailable draw and manual verification', async () => {
  const { window } = new JSDOM(readFileSync('src/index.html', 'utf8'), {
    url: 'https://test.local',
  })
  Object.assign(globalThis, {
    window,
    document: window.document,
    Option: window.Option,
    fetch: async () => new Response(null, { status: 503 }),
  })
  window.HTMLElement.prototype.scrollIntoView = () => {}
  await import('../src/app.js')
  const $ = (id) => document.getElementById(id)
  assert.equal(document.querySelectorAll('.draw').length, 5)
  assert.equal($('game').value, '42')
  $('date').value = '2026-12-24'
  $('date').dispatchEvent(new window.Event('input', { bubbles: true }))
  function enter(group, values) {
    group.querySelectorAll('input').forEach((el, i) => {
      el.value = String(values[i])
      el.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
  }
  enter($('lines'), [24, 34, 38, 31, 27, 32])
  $('add').click()
  enter($('lines').lastElementChild, [1, 2, 3, 24, 27, 32])
  $('check').click()
  assert.match($('outcome').textContent, /Possible jackpot/)
  assert.match($('outcome').textContent, /Category IV/)
  enter($('lines').lastElementChild, [1, 2, 3, 24, 24, 32])
  assert($('outcome').hidden)
  $('check').click()
  assert.match($('error').textContent, /six different/)
  $('lines').querySelector('button').click()
  $('date').value = '2001-01-02'
  $('date').dispatchEvent(new window.Event('input', { bubbles: true }))
  assert(!$('manual').hidden)
  $('check').click()
  assert($('outcome').hidden)
  enter($('manual'), [1, 2, 3, 4, 5, 6])
  $('check').click()
  assert.match($('outcome').textContent, /Manually entered draw/)
  assert.match($('outcome').textContent, /No prize/)
  document.querySelector('.draw').click()
  assert.equal($('game').value, '58')
  assert($('manual').hidden)
  assert($('outcome').hidden)
  window.close()
})
