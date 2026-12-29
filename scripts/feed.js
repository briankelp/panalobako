import { missingDraws } from '../src/freshness.js'
import { results } from '../src/results.js'
import { readFileSync, writeFileSync } from 'node:fs'
const feed = await results()
const previous = JSON.parse(readFileSync('src/snapshot.json'))
if (feed.draws[0].date < previous[0].date)
  throw Error('Upstream returned older data')
const key = (draw) => draw.date + '/' + draw.game
const map = new Map(previous.map((draw) => [key(draw), draw]))
for (const draw of feed.draws) {
  const id = key(draw)
  map.set(id, { ...map.get(id), ...draw })
}
const rows = [...map.values()]
  .sort((a, b) => b.date.localeCompare(a.date) || b.game - a.game)
  .slice(0, 3000)
const { date, missing } = missingDraws(rows, feed.at)
if (missing.length)
  console.warn(`::warning::Awaiting PCSO results for ${date} games ${missing.join(', ')}`)
writeFileSync(
  'src/snapshot.json',
  '[\n' + rows.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n',
)
console.log(rows.length, 'draws through', rows[0].date)

const path = 'docs/PanaloBaKo.html'
const html = readFileSync(path, 'utf8')
const marker = '<script id="offline-archive">'
const start = html.indexOf(marker)
const end = html.indexOf('</script>', start)
if (start < 0 || end < 0) throw Error('Missing offline draw list')
writeFileSync(
  path,
  html.slice(0, start + marker.length) +
    'window.offlineDraws=' +
    readFileSync('src/snapshot.json', 'utf8') +
    html.slice(end),
)
