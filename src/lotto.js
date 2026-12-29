export const source = 'https://www.pcso.gov.ph/searchlottoresult.aspx'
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
    typeof row.game === 'number' &&
    typeof row.date === 'string' &&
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
function parsePrintedDate(s) {
  const iso = s.match(/\b20\d\d-\d\d-\d\d\b/)
  if (iso && validDate(iso[0])) return iso[0]
  const m = s.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d\d)\b/)
  if (m && m[1] > 12) {
    const d = m[3] + '-' + two(m[2]) + '-' + two(m[1])
    if (validDate(d)) return d
  }
  const a = s.match(/\b(\d{1,2})[ .\/-]*([A-Za-z]{3})[ .\/-]*(\d{4}|\d{2})\b/)
  const b = s.match(/\b([A-Za-z]{3})[ .\/-]+(\d{1,2})[ .\/-]+(\d{4}|\d{2})\b/)
  if (!a && !b) return ''
  const month =
    'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'
      .split(' ')
      .indexOf((a ? a[2] : b[1]).toUpperCase()) + 1
  const date =
    '20' + (a || b)[3].slice(-2) + '-' + two(month) + '-' + two(a ? a[1] : b[2])
  return validDate(date) ? date : ''
}
export function readTicket(text) {
  const gameText = text.toUpperCase()
  const match = gameText.match(/\b6\s*[\/|]\s*(42|45|49|55|58)\b/)
  const game = match
    ? Number(match[1])
    : /\bULTRA\b/.test(gameText)
      ? 58
      : /\bGRAND\b/.test(gameText)
        ? 55
        : /\bSUPER\s*LOTTO\b/.test(gameText)
          ? 49
          : /\bMEGA\s*LOTTO\b/.test(gameText)
            ? 45
            : null
  const lines = []
  let date = ''
  for (const row of gameText.split(/[\r\n]+/)) {
    if (/\bDRAW\b/.test(row)) {
      date = parsePrintedDate(row) || date
      continue
    }
    if (/START\s*:/.test(row)) {
      const [start, end] = row.split(/END\s*:/)
      if (end && parsePrintedDate(start) === parsePrintedDate(end))
        date = parsePrintedDate(start)
      continue
    }
    if (/PRICE|AGENT|PHP|SERIAL|TOTAL|VALID|TR:|AMOUNT/.test(row)) continue
    const normalized = row
      .trim()
      .replace(/^[^\dA-Z]*[A-F]\s*[:.)\-]?\s*/, '')
      .replace(/[\[(]?\s*(?:LP|QP|[IL1\[]P|L[PF]|S|R)[\])]?[.\s]*$/, '')
      .replace(/\bO(?=\d)/g, '0')
      .replace(/(?<=\d)O\b/g, '0')
    if (/[^\d\s:.,;·°–—|()\-]/.test(normalized)) continue
    const numbers = normalized.match(/\d+/g) || []
    if (
      numbers.some((n) => n.length > 4) ||
      numbers.length < 4 ||
      numbers.length > 6
    )
      continue
    const values = numbers.flatMap((n) =>
      n.length === 4 && numbers.length < 6
        ? [+n.slice(0, 2), +n.slice(2)]
        : [+n],
    )
    if (validLine(game || 58, values)) lines.push(values)
  }
  return { game, date, lines }
}
