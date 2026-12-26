export const source = 'https://www.pcso.gov.ph/SearchLottoResult.aspx'
export const games = {
  42: { name: 'Lotto', days: [2, 4, 6], color: 'green' },
  45: { name: 'Mega Lotto', days: [1, 3, 5], color: 'orange' },
  49: { name: 'Super Lotto', days: [0, 2, 4], color: 'purple' },
  55: { name: 'Grand Lotto', days: [1, 3, 6], color: 'red' },
  58: { name: 'Ultra Lotto', days: [0, 2, 5], color: 'blue' },
}
export const label = (game) => games[game].name + ' 6/' + game
export const two = (n) => String(n).padStart(2, '0')
export const today = (ms = Date.now()) =>
  new Date(ms + 8 * 3600000).toISOString().slice(0, 10)
export function validDate(s) {
  return (
    /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  )
}
export function validLine(game, numbers) {
  return (
    Object.hasOwn(games, game) &&
    Array.isArray(numbers) &&
    numbers.length === 6 &&
    new Set(numbers).size === 6 &&
    numbers.every((n) => Number.isInteger(n) && n > 0 && n <= game)
  )
}
export function validDraw(row) {
  return (
    row &&
    validDate(row.date) &&
    row.date <= today() &&
    validLine(row.game, row.numbers)
  )
}
export function compare(game, date, line, draw) {
  if (
    !validDraw(draw) ||
    draw.date !== date ||
    draw.game !== game ||
    !validLine(game, line)
  )
    return null
  const hits = line.filter((n) => draw.numbers.includes(n))
  const tier = [
    null,
    null,
    null,
    'Category IV',
    'Category III',
    'Category II',
    'Jackpot',
  ][hits.length]
  return { hits, tier }
}
export function readTicket(text) {
  const match = text.match(/\b6\s*[\/|]\s*(42|45|49|55|58)\b/)
  const game = match ? Number(match[1]) : null
  const lines = []
  let date = ''
  for (const row of text.split(/[\r\n]+/)) {
    if (/\bdraw\b/i.test(row)) {
      const m = row.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d\d)\b/)
      const iso = row.match(/\b20\d\d-\d\d-\d\d\b/)
      const candidate =
        iso?.[0] ||
        (m && m[1] > 12 ? m[3] + '-' + two(m[2]) + '-' + two(m[1]) : '')
      if (validDate(candidate)) date = candidate
      continue
    }
    // Never split long IDs, system plays, or dates into a six-number bet.
    const parts = row
      .replace(/([0-9])\s*[Oo](?=\d)/g, '$1 0')
      .replace(/\b[Oo](?=\d)/g, '0')
      .match(
        /^\s*(?:[A-F][.):\-]?\s*)?((?:\d{1,2}[ \t.,:|–—-]+){5}\d{1,2})(?:\s*(?:LP|QP|S|R|[A-F]))?\s*$/i,
      )
    if (!parts) continue
    const values = parts[1].match(/\d+/g).map(Number)
    if (validLine(game || 58, values)) lines.push(values)
  }
  return { game, date, lines }
}
