import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  games,
  compare,
  validLine,
  readTicket,
  today,
  validDate,
} from '../src/lotto.js'
import { parseResults } from '../src/results.js'
import { createWorker } from 'tesseract.js'

const date = '2025-01-02',
  numbers = [1, 2, 3, 4, 5, 6]
for (const game of Object.keys(games).map(Number)) {
  test(
    '6/' + game + ' boundaries, all prize tiers and order independence',
    () => {
      assert.equal(validLine(game, [1, 2, 3, 4, 5, game]), true)
      for (const last of [0, -2, 5, game + 1, 6.2, null, '7'])
        assert.equal(validLine(game, [1, 2, 3, 4, 5, last]), false)
      const draw = { game, date, numbers }
      for (let hits = 0; hits <= 6; hits++) {
        const line = numbers.map((n) => (n <= hits ? n : n + 6)).reverse()
        const match = compare(game, date, line, draw)
        assert.equal(match.hits.length, hits)
        assert.equal(
          match.tier,
          [
            null,
            null,
            null,
            'Category IV',
            'Category III',
            'Category II',
            'Jackpot',
          ][hits],
        )
      }
      assert.equal(compare(game, date, numbers, null), null)
      assert.equal(compare(game, date, numbers, { ...draw, game: 1 }), null)
      assert.equal(
        compare(game, date, numbers, { ...draw, date: '2025-01-03' }),
        null,
      )
    },
  )
}
test('Manila date boundary and calendar checks', () => {
  assert.equal(today(Date.parse('2026-03-01T16:00Z')), '2026-03-02')
  assert(!validDate('2026-02-29'))
  assert(validDate('2024-02-29'))
})
test('parse PCSO table only, rejecting corrupt or conflicting draws', () => {
  const row =
    '<tr><td valign="middle">Megalotto 6/45</td><td>06-04-31-20-02-36</td><td>1/3/2025</td><td>100.00</td><td>0</td></tr>'
  const table = (rows) =>
    '<table class="Grid search-lotto-result-table"><th>COMBINATIONS</th><th>DRAW DATE</th>' +
    rows +
    '</table>'
  const html = table(row + '<tr><td>3D Lotto 2PM</td><td>6-6-6</td></tr>')
  assert.deepEqual(parseResults(html), [
    {
      game: 45,
      date: '2025-01-03',
      numbers: [6, 4, 31, 20, 2, 36],
      jackpot: 100,
      winners: 0,
    },
  ])
  for (const bad of [
    row,
    table(row + row),
    html.replace('06-04', '46-04'),
    html.replace('06-04', '04-04'),
    html.replace('1/3/2025', '2/30/2025'),
    table(''),
  ])
    assert.throws(() => parseResults(bad))
})
test('scan parser skips IDs, dates, incomplete rows, system bets and duplicates', () => {
  const sample =
    'Mega Lotto 6/45\nDRAW 06/09/2025\nA. 01-02-03-04-05-06 LP\nB 1 2 3 4 5 6 7\n01 02 03 04 05 05\n01 02 03 04 05 46\n123456789012\n1 2 3 4 5'
  assert.deepEqual(readTicket(sample), { game: 45, date: '', lines: [numbers] })
})
test('read a synthetic three-line image using the bundled language data', async () => {
  const w = await createWorker('eng', 1, {
    langPath: './node_modules/@tesseract.js-data/eng/4.0.0_best_int',
    cacheMethod: 'none',
  })
  try {
    await w.setParameters({ tessedit_pageseg_mode: '6' })
    const { data } = await w.recognize('test/sample.png')
    const ticket = readTicket(data.text)
    assert.equal(ticket.game, 42)
    assert.equal(ticket.date, '2026-12-24')
    assert.deepEqual(ticket.lines, [
      [32, 27, 31, 38, 34, 24],
      [1, 2, 3, 24, 27, 32],
      numbers,
    ])
  } finally {
    await w.terminate()
  }
})

test('thermal print, Lucky Pick, single named month and unrelated purchase date', () => {
  const sample =
    'SUPER LOTTO\n A: O1 02 03 04 05 06 (LP)\nTicket Price P25.00\nDraw 0000732 TUE 10-Nov-26\n09-Nov-26 19:20'
  assert.deepEqual(readTicket(sample), {
    game: 49,
    date: '2026-11-10',
    lines: [numbers],
  })
  assert.equal(readTicket('Start: Nov-10-26 End: Nov-12-26').date, '')
  assert.equal(readTicket('Start: Nov-10-26 End: Nov-10-26').date, '2026-11-10')
})
test('monthly PCSO archive uses known lottery codes and rejects invalid or duplicate rows', async () => {
  const { parseArchive } = await import('../src/results.js')
  const row = {
    lottery: 'GL55',
    drawDate: '2025-01-01',
    result: ['01', '02', '03', '04', '05', '06'],
  }
  const markup = (...draws) =>
    '<script id="__NEXT_DATA__" type="application/json">' +
    JSON.stringify({ props: { pageProps: { month: '2025-01', draws } } }) +
    '</script>'
  assert.deepEqual(parseArchive(markup(row, { lottery: '2DL' }), '2025-01'), [
    { game: 55, date: '2025-01-01', numbers },
  ])
  assert.throws(() => parseArchive(markup(row, row)))
  assert.throws(() => parseArchive(markup(row), '2024-12'))
})

test('refresh prefers the PCSO search table and fills missing games', async (t) => {
  const { results } = await import('../src/results.js')
  const html = `<table class="Grid search-lotto-result-table">
    <tr><th>LOTTO GAME</th><th>COMBINATIONS</th><th>DRAW DATE</th><th>JACKPOT (PHP)</th><th>WINNERS</th></tr>
    <tr><td>Superlotto 6/49</td><td>08-18-29-45-39-07</td><td>12/29/2026</td><td>36,081,026.02</td><td>0</td></tr>
    <tr><td>6D Lotto</td><td>7-8-9-5-4-2</td><td>12/29/2026</td></tr>
  </table>`
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(html))
  const at = Date.parse('2026-12-29T14:00Z')
  const archive = (rows) => new Response(
    '<script id="__NEXT_DATA__">' +
    JSON.stringify({ props: { pageProps: { month: '2026-12', draws: rows } } }) +
    '</script>',
  )
  const other = { lottery: 'UL58', drawDate: '2026-12-29', result: numbers }
  request.mock.mockImplementation(async (url) =>
    url.endsWith('.aspx') ? new Response(html) : archive([
      other, { ...other, lottery: 'SL49' }, { ...other, lottery: 'LOTTO42' },
    ]),
  )
  const feed = await results(at)
  assert.deepEqual(feed.draws.map((r) => r.game), [49, 58, 42])
  assert.deepEqual(feed.draws.slice(0, 1), [
    {
      game: 49,
      date: '2026-12-29',
      numbers: [8, 18, 29, 45, 39, 7],
      jackpot: 36081026.02,
      winners: 0,
    },
  ])
  assert.equal(request.mock.callCount(), 2)
  assert.equal(
    request.mock.calls[0].arguments[0],
    'https://www.pcso.gov.ph/searchlottoresult.aspx',
  )
  assert.equal(request.mock.calls[1].arguments[0],
    'https://lottomatik.pcso.gov.ph/lotto-results/2026/12')
  request.mock.mockImplementation(async (url) =>
    url.endsWith('lotto-results') ? archive([other]) : new Response(null, { status: 403 }),
  )
  assert.deepEqual((await results(at)).draws, [
    { game: 58, date: '2026-12-29', numbers },
  ])
  request.mock.mockImplementation(async () => new Response('Access Denied'))
  await assert.rejects(results(at), /No valid results/)
})
