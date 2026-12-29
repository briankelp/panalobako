import { missingDraws } from './freshness.js'
import { source, games, validDraw, two } from './lotto.js'

function prize(amount, count) {
  const fields = {}
  const value = String(amount).replace(/,/g, '')
  if (/^\d{1,12}(?:\.\d{1,2})?$/.test(value) && Number(value) > 0)
    fields.jackpot = Number(value)
  if (/^\d{1,7}$/.test(String(count))) fields.winners = Number(count)
  return fields
}

export function parseResults(html) {
  const table = html.match(
    /<table\b[^>]*search-lotto-result-table[^>]*>([\s\S]*?)<\/table>/i,
  )?.[1]
  if (!table || !/COMBINATIONS/i.test(table) || !/DRAW DATE/i.test(table))
    throw Error('Unexpected PCSO table')
  const draws = new Map()
  for (const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(
      (m) =>
        m[1]
          .replace(/<[^>]*>/g, '')
          .replace(/&nbsp;/gi, ' ')
          .trim(),
    )
    const [name, combo, rawDate] = cells
    const game = Number(name?.match(/6\s*\/\s*(42|45|49|55|58)$/)?.[1])
    if (!game) continue
    if (
      name.replace(/\s/g, '').toLowerCase() !==
        games[game].name.replace(' ', '').toLowerCase() + '6/' + game ||
      !/^\d{1,2}(?:-\d{1,2}){5}$/.test(combo) ||
      !/^\d{1,2}\/\d{1,2}\/20\d\d$/.test(rawDate)
    )
      throw Error('Malformed PCSO row')
    const [month, day, year] = rawDate.split('/')
    const draw = {
      game,
      date: [year, two(month), two(day)].join('-'),
      numbers: combo.split('-').map(Number),
      ...prize(cells[3], cells[4]),
    }
    const key = game + draw.date
    if (!validDraw(draw) || draws.has(key))
      throw Error('Invalid or repeated draw')
    draws.set(key, draw)
  }
  if (!draws.size) throw Error('Missing results')
  return [...draws.values()].sort((a, b) => b.date.localeCompare(a.date))
}

export const lottoMatik = 'https://lottomatik.pcso.gov.ph/lotto-results'
export function parseArchive(html, month) {
  const data = JSON.parse(
    html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1],
  ).props.pageProps
  if (month && month !== data.month) throw Error('Wrong month')
  const rows = data.draws || data.latestResults
  const gamesByCode = { LOTTO42: 42, ML45: 45, SL49: 49, GL55: 55, UL58: 58 }
  const draws = [],
    keys = new Set()
  for (const r of rows) {
    if (!Object.hasOwn(gamesByCode, r.lottery)) continue
    const draw = {
      game: gamesByCode[r.lottery],
      date: r.drawDate,
      numbers: r.result.map(Number),
      ...prize(r.jackpot, r.totalWinners),
    }
    const key = draw.game + '/' + draw.date
    if (
      !validDraw(draw) ||
      keys.has(key) ||
      (month && !draw.date.startsWith(month + '-'))
    )
      throw Error('Bad archive data')
    keys.add(key)
    draws.push(draw)
  }
  if (!draws.length) throw Error('Empty draw archive')
  return draws.sort((a, b) => b.date.localeCompare(a.date))
}

async function readPage(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    redirect: 'error',
    cache: 'no-store',
  })
  if (!response.ok) throw Error(`HTTP ${response.status}`)
  return response.text()
}

export async function results(at = Date.now()) {
  const { date } = missingDraws([], at)
  // Before 9 PM on the first of the month, the last draw is in the prior month.
  const month = date.slice(0, 7)
  const pages = [
    [source, parseResults],
    [lottoMatik + '/' + month.replace('-', '/'), (html) => parseArchive(html, month)],
    [lottoMatik, parseArchive],
  ]
  const draws = new Map()
  for (const [url, parse] of pages) {
    try {
      const rows = parse(await readPage(url))
      console.log(`Read ${rows.length} draws from ${url}`)
      for (const row of rows) {
        const key = row.date + '/' + row.game
        // The search table takes precedence over both LottoMatik pages.
        if (!draws.has(key)) draws.set(key, row)
      }
      if (!missingDraws([...draws.values()], at).missing.length) break
    } catch (error) {
      console.warn(`${url}: ${error.message}`)
    }
  }
  if (!draws.size) throw Error('No valid results from PCSO or LottoMatik')
  return {
    draws: [...draws.values()].sort((a, b) => b.date.localeCompare(a.date)),
    at,
  }
}
