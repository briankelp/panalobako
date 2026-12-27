import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeTicketRows, textRows } from '../src/rows.js'
import { missingDraws } from '../src/freshness.js'
import { pairCandidates } from '../src/vision.js'

const A = [2, 11, 18, 23, 33, 44],
  B = [4, 16, 28, 29, 39, 51]
const digit = (y, numbers) => ({ y, numbers, height: 20, score: 0.97 })
const ocr = (text, y) => ({ text, bbox: { y0: 2 * y - 20, y1: 2 * y + 20 } })
const read = (...lines) => textRows([{ paragraphs: [{ lines }] }], 2, 58)
const a = ocr('A: 02 11 18 23 33 44 LP', 80)
const b = ocr('B: 04 16 28 29 39 51 LP', 114)
test('independent readers that each missed a different line preserve both plays', () => {
  for (const [vision, text] of [
    [digit(81, A), b],
    [digit(115, B), a],
  ]) {
    const merged = mergeTicketRows([vision], read(text), 58)
    assert.deepEqual(merged.lines, [A, B])
    assert.equal(merged.disputed, false)
  }
})
test('keep identical plays at different positions and leave slots for missing or disputed digits', () => {
  assert.deepEqual(
    mergeTicketRows([digit(80, A), digit(114, A)], read(a), 58).lines,
    [A, A],
  )
  assert.deepEqual(mergeTicketRows([], read(b), 58).lines, [
    Array(6).fill(null),
    B,
  ])
  const conflict = mergeTicketRows(
    [digit(80, [3, ...A.slice(1)])],
    read(a, b),
    58,
  )
  assert(conflict.disputed && conflict.incomplete)
  assert.deepEqual(conflict.lines, [[null, ...A.slice(1)], B])
})
test('pair detector accepts the wider gap between two narrow ones', () => {
  const glyph = (x) => ({ l: x - 4, r: x + 4, x, y: 40, w: 9, h: 21 })
  const pairs = pairCandidates([glyph(20), glyph(46)])
  assert.equal(pairs.length, 1)
  assert.equal(pairs[0].x, 33)
})
test('Manila 9 PM switches the expected draw, including partial publication and midnight', () => {
  const at = (t) => Date.parse('2026-12-27T' + t + 'Z')
  assert.equal(missingDraws([], at('12:59')).date, '2026-12-26')
  assert.deepEqual(missingDraws([], at('13:00')).missing, [49, 58])
  const partial = [
    { game: 49, date: '2026-12-27' },
    { game: 58, date: '2026-12-25' },
  ]
  assert.deepEqual(missingDraws(partial, at('16:12')).missing, [58])
})
