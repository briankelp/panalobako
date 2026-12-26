import { parseArchive, lottoMatik } from '../src/results.js'
import { today } from '../src/lotto.js'
import { readFileSync, writeFileSync } from 'node:fs'
const rows = []
for (let i = 0; i < 13; i++) {
  const d = new Date(today().slice(0, 7) + '-01')
  d.setUTCMonth(d.getUTCMonth() - i)
  const month = d.toISOString().slice(0, 7)
  const html = process.argv[2]
    ? readFileSync(process.argv[2] + '/' + month, 'utf8')
    : await (await fetch(lottoMatik + '/' + month.replace('-', '/'))).text()
  rows.push(...parseArchive(html, month))
}
console.log(rows.length, 'draws', rows.at(-1).date, rows[0].date)
writeFileSync(
  'src/snapshot.json',
  '[\n' + rows.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n',
)
