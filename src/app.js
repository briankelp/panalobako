import {
  games,
  source,
  two,
  label,
  validDraw,
  validLine,
  compare,
  today,
} from './lotto.js'
import { icon } from './icons.js'
import { setupScanner } from './scanner.js'
import snapshot from './snapshot.json' with { type: 'json' }
const $ = (id) => document.getElementById(id)
const dateText = (s) =>
  new Date(s).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
const currentGame = () => Number($('game').value)
const getDraw = () =>
  draws.find((d) => d.game === currentGame() && d.date === $('date').value)
const key = (d) => d.game + '/' + d.date
let draws = [],
  untouched = true
function selectLatest() {
  $('date').value = draws.find((d) => d.game === currentGame())?.date || ''
}
function merge(rows) {
  const map = new Map(draws.map((d) => [key(d), d]))
  for (const d of rows)
    if (validDraw(d) && typeof d.game === 'number') map.set(key(d), d)
  draws = [...map.values()]
    .sort((a, b) => b.date.localeCompare(a.date) || b.game - a.game)
    .slice(0, 3000)
}

function balls(d) {
  return (
    '<span class="balls ' +
    games[d.game].color +
    '">' +
    d.numbers
      .map((n) => '<span class="ball"><b>' + two(n) + '</b></span>')
      .join(' ') +
    '</span>'
  )
}
function renderDraws() {
  $('draws').replaceChildren()
  for (const game of Object.keys(games).reverse().map(Number)) {
    const d = draws.find((d) => d.game === game)
    if (!d) continue
    const button = document.createElement('button')
    button.className = 'draw'
    button.title = 'Select this game and date'
    button.innerHTML =
      '<span class="rowTitle">' +
      label(game) +
      '<time>' +
      dateText(d.date) +
      '</time></span>' +
      balls(d)
    button.onclick = () => {
      untouched = false
      $('game').value = game
      $('date').value = d.date
      update(true)
      $('ticket').scrollIntoView({ block: 'center' })
      $('lines').querySelector('input').focus({ preventScroll: true })
    }
    $('draws').append(button)
  }
}
async function refresh() {
  if (window.embedded || window.location.protocol === 'file:') {
    $('refresh').hidden = true
    $('download').hidden = true
    $('status').textContent = 'Offline · Through ' + dateText(draws[0].date)
    return
  }
  $('refresh').disabled = true
  $('status').textContent = 'Updating…'
  try {
    // Pages can lag behind updates made by GitHub Actions. Use the
    // public archive on main and fall back to the copy shipped on Pages.
    const sources = ['./results.json']
    if (window.location.hostname === 'briankelp.github.io')
      sources.unshift(
        'https://raw.githubusercontent.com/briankelp/panalobako/main/docs/results.json',
      )
    let live
    for (const url of sources) {
      try {
        const response = await fetch(url, {
          cache: 'no-cache',
          signal: AbortSignal.timeout(6000),
          credentials: 'omit',
        })
        if (!response.ok) continue
        const rows = await response.json()
        if (Array.isArray(rows) && rows.length && rows.every(validDraw)) {
          live = rows
          break
        }
      } catch {}
    }
    if (!live) throw Error('Archive unavailable')
    const old = getDraw()
    merge(live)
    if (untouched) selectLatest()
    try {
      localStorage.setItem('pcso-draws', JSON.stringify(draws))
    } catch {}
    renderDraws()
    if (JSON.stringify(old) !== JSON.stringify(getDraw())) update(true)
    $('status').textContent = 'Through ' + dateText(draws[0].date)
  } catch {
    $('status').textContent =
      'Offline archive · Through ' + dateText(draws[0].date)
  } finally {
    $('refresh').disabled = false
  }
}
function clearOutcome() {
  $('error').textContent = ''
  $('outcome').hidden = true
  $('outcome').replaceChildren()
}
function update(reset = false) {
  clearOutcome()
  $('date').max = today()
  if (reset)
    $('manual')
      .querySelectorAll('input')
      .forEach((i) => (i.value = ''))
  const date = $('date').value,
    game = currentGame()
  const manual = !!date && !!game && date <= today() && !getDraw()
  $('manual').hidden = !manual
  $('manual')
    .querySelectorAll('input')
    .forEach((i) => (i.disabled = !manual))
  if (!manual) return
  const scheduled = games[game].days.includes(new Date(date).getUTCDay())
  const days = games[game].days
    .map((n) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][n])
    .join(', ')
  const message = scheduled
    ? 'No saved result for this date.'
    : 'Usually drawn ' + days + '. Double-check the date.'
  $('why').innerHTML =
    message +
    ' If the draw is complete, enter the six numbers from <a href="' +
    source +
    '" target="_blank" rel="noopener noreferrer">PCSO</a>.'
}
function boxes(node, prefix, numbers = []) {
  for (let j = 0; j < 6; j++) {
    const input = document.createElement('input')
    input.inputMode = 'numeric'
    input.maxLength = 2
    input.placeholder = '–'
    input.setAttribute('aria-label', prefix + ' number ' + (j + 1))
    if (numbers[j]) input.value = two(numbers[j])
    input.oninput = () => {
      input.value = input.value.replace(/[^0-9]/g, '')
      if (input.value.length === 2) input.nextElementSibling?.focus()
    }
    input.onfocus = () => input.select()
    input.onblur = () => {
      if (input.value) input.value = two(input.value)
    }
    input.onkeydown = (e) => {
      if (e.key === 'Backspace' && !input.value)
        input.previousElementSibling?.focus()
    }
    input.onpaste = (e) => {
      const raw = e.clipboardData.getData('text').trim()
      if (raw.length <= 2) return
      e.preventDefault()
      const nums = raw.match(/\d+/g)
      if (nums?.length !== 6 || nums.some((n) => n.length > 2)) {
        $('error').textContent =
          'Paste exactly six numbers separated by spaces, commas or dashes.'
        return
      }
      untouched = false
      clearOutcome()
      nums.forEach((n, i) => (node.children[i].value = two(n)))
      node.lastElementChild.focus()
    }
    node.append(input)
  }
}
let nextLine = 0
function addLine(numbers) {
  const row = document.createElement('div')
  row.className = 'play'
  const group = document.createElement('div')
  group.className = 'boxes'
  boxes(group, 'Line ' + ++nextLine, numbers)
  row.append(group)
  if ($('lines').childElementCount) {
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'plain'
    remove.setAttribute('aria-label', 'Remove line ' + nextLine)
    remove.innerHTML = icon('close')
    remove.onclick = () => {
      row.remove()
      clearOutcome()
    }
    row.append(remove)
  }
  $('lines').append(row)
  clearOutcome()
  return group.firstElementChild
}
function setLines(rows = []) {
  $('lines').replaceChildren()
  nextLine = 0
  if (!rows.length) addLine()
  else rows.forEach(addLine)
}
function values(group) {
  return [...group.children].map((i) => Number(i.value))
}
function submit(e) {
  e.preventDefault()
  clearOutcome()
  const game = currentGame(),
    date = $('date').value
  const lines = [...$('lines').querySelectorAll('.boxes')].map(values)
  const bad = lines.findIndex((line) => !validLine(game, line))
  if (bad >= 0) {
    $('error').textContent =
      'Line ' +
      (bad + 1) +
      ' needs six different numbers from 1 to ' +
      game +
      '.'
    return
  }
  const official = getDraw()
  const draw = official || {
    game,
    date,
    numbers: values($('manual').querySelector('.boxes')),
  }
  if (!validDraw(draw)) {
    $('error').textContent =
      'Enter six different winning numbers from 1 to ' +
      game +
      ' for a completed draw.'
    return
  }
  const report = $('outcome')
  report.innerHTML =
    '<h2>' +
    label(game) +
    '</h2><p>' +
    dateText(date) +
    ' · ' +
    (official ? 'PCSO draw' : 'Manually entered draw') +
    '</p>' +
    balls(draw)
  lines.forEach((line, i) => {
    const { hits, tier } = compare(game, date, line, draw)
    const title =
      'Line ' +
      (i + 1) +
      ' · ' +
      hits.length +
      '/6 · ' +
      (tier
        ? 'Possible ' + (tier === 'Jackpot' ? 'jackpot' : tier + ' prize')
        : 'No prize')
    const nums = line
      .map((n) => (hits.includes(n) ? '<mark>' + two(n) + '</mark>' : two(n)))
      .join(' &nbsp; ')
    report.insertAdjacentHTML(
      'beforeend',
      '<strong class="' +
        (tier ? 'win' : '') +
        '">' +
        title +
        '</strong><p>' +
        nums +
        '</p>',
    )
  })
  report.insertAdjacentHTML(
    'beforeend',
    '<p>Double-check every line, the game and date. Only PCSO can validate a ticket and confirm the payout.</p><a target="_blank" rel="noopener noreferrer" href="' +
      source +
      '">Verify with PCSO ' +
      icon('external') +
      '</a>',
  )
  report.hidden = false
  report.focus({ preventScroll: true })
  report.scrollIntoView({ block: 'center' })
}

merge(window.offlineDraws || snapshot)
try {
  merge(JSON.parse(localStorage.getItem('pcso-draws') || '[]'))
} catch {}
for (const game of Object.keys(games))
  $('game').add(new Option(label(game), game))
$('game').value = '42'
selectLatest()
$('game').onchange = () => {
  if (
    $('scanned').hidden &&
    ![...$('lines').querySelectorAll('input')].some((i) => i.value)
  )
    selectLatest()
  update(true)
}
$('date').oninput = () => update(true)
$('ticket').oninput = () => {
  untouched = false
  clearOutcome()
}
$('ticket').onsubmit = submit
$('add').onclick = () => addLine().focus()
$('reset').onclick = () => {
  if (!$('scanned').hidden) $('clear').click()
  else setLines()
  update(true)
}
$('refresh').onclick = refresh
$('help').onclick = () => $('guide').showModal()
document
  .querySelectorAll('[data-close]')
  .forEach((b) => (b.onclick = () => b.closest('dialog').close()))
boxes($('manual').querySelector('.boxes'), 'Winning')
setLines()
update()
renderDraws()
refresh()
setupScanner({
  start(busy) {
    untouched = false
    $('ticket').inert = busy
    $('check').disabled = busy
    clearOutcome()
  },
  load(ticket) {
    if (ticket) {
      $('game').value = ticket.game || ''
      $('date').value = ticket.date || ''
    }
    setLines(ticket?.lines)
    update(true)
  },
})
