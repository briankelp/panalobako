import { source, games, validDraw, two } from './lotto.js'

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
    }
    const key = game + draw.date
    if (!validDraw(draw) || draws.has(key))
      throw Error('Invalid or repeated draw')
    draws.set(key, draw)
  }
  if (!draws.size) throw Error('Missing results')
  return [...draws.values()].sort((a, b) => b.date.localeCompare(a.date))
}

let cached, pending
export async function results() {
  if (cached && Date.now() - cached.at < 300000) return cached
  if (!pending)
    pending = (async () => {
      const res = await fetch(source, {
        signal: AbortSignal.timeout(9500),
        redirect: 'error',
      })
      if (!res.ok) throw Error('PCSO unavailable')
      cached = { draws: parseResults(await res.text()), at: Date.now() }
      return cached
    })().finally(() => {
      pending = null
    })
  return pending
}
