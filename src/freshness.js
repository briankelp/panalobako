import { games, today } from './lotto.js'

// Use the Manila calendar even when the phone is set to another time zone.
// A scheduled date is only a hint. Never manufacture or substitute a draw.
export function missingDraws(draws, ms = Date.now()) {
  const date = today(ms - 21 * 3600000)
  const weekday = new Date(date).getUTCDay()
  const missing = Object.keys(games)
    .map(Number)
    .filter(
      (game) =>
        games[game].days.includes(weekday) &&
        !draws.some((d) => d.game === game && d.date === date),
    )
  return { date, missing }
}

export function checkTime() {
  return (
    new Date().toLocaleTimeString('en-US', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      minute: '2-digit',
    }) + ' PHT'
  )
}
