import { missingDraws, checkTime } from './freshness.js'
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
    if (validDraw(d) && typeof d.game === 'number')
      map.set(key(d), { ...map.get(key(d)), ...d })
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
const pesos = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
})
let limit = 10
function renderDraws() {
  const history = !$('filters').hidden
  const gameFilter = Number($('filterGame').value),
    dateFilter = $('filterDate').value
  const rows = history
    ? draws.filter(
        (d) =>
          (!gameFilter || gameFilter === d.game) &&
          (!dateFilter || dateFilter === d.date),
      )
    : Object.keys(games)
        .reverse()
        .map((game) => draws.find((d) => d.game === Number(game)))
        .filter(Boolean)
  $('more').hidden = rows.length <= limit
  $('draws').replaceChildren()
  if (!rows.length) $('draws').textContent = 'No saved draw for this selection.'
  for (const d of rows.slice(0, limit)) {
    const game = d.game
    const button = document.createElement('button')
    button.className = 'draw ' + games[game].color
    button.title =
      'Check numbers for ' + label(game) + ' on ' + dateText(d.date)
    button.innerHTML =
      '<span class="rowTitle"><span>' +
      label(game) +
      '</span><time>' +
      dateText(d.date) +
      '</time></span>' +
      balls(d) +
      '<span class="prize">' +
      (Number.isFinite(d.jackpot) ? pesos.format(d.jackpot) : '—') +
      '</span><span class="winners">' +
      (Number.isInteger(d.winners)
        ? d.winners + '<span> winner' + (d.winners === 1 ? '' : 's') + '</span>'
        : '—') +
      '</span>' +
      icon('right')
    button.onclick = () => {
      untouched = false
      $('game').value = game
      $('date').value = d.date
      showForm()
    }
    $('draws').append(button)
  }
}
function showForm() {
  $('scanner').hidden = true
  $('review').hidden = false
  update(true)
  $('review').scrollIntoView({ block: 'start' })
  $('lines').querySelector('input').focus({ preventScroll: true })
}
$('enter').onclick = showForm
$('edit').onclick = () => {
  clearOutcome()
  $('game').focus()
}
$('more').onclick = () => {
  limit += 10
  renderDraws()
}
function filter() {
  limit = 10
  renderDraws()
}
$('filterGame').onchange = $('filterDate').onchange = filter
$('filterDate').max = today()
$('resetFilters').onclick = () => {
  $('filterGame').value = $('filterDate').value = ''
  filter()
}
$('history').onclick = () => {
  const open = $('filters').hidden
  $('filters').hidden = !open
  $('history').setAttribute('aria-expanded', open)
  $('resultsTitle').textContent = open ? 'Draw history' : 'Latest draws'
  $('history').innerHTML =
    icon(open ? 'close' : 'history') + (open ? 'Latest draws' : 'Draw history')
  filter()
}
function theme(dark) {
  document.documentElement.classList.toggle('dark', dark)
  $('theme').setAttribute('aria-pressed', dark)
  $('theme').innerHTML = icon(dark ? 'sun' : 'moon')
}
try {
  theme(localStorage.getItem('theme') === 'dark')
} catch {}
$('theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark')
  theme(dark)
  try {
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  } catch {}
}
const offline = !!window.embedded || window.location.protocol === 'file:'
let lastChecked = 0,
  pendingTicket = false
function showFreshness() {
  const { date, missing } = missingDraws(draws)
  $('pending').hidden = !missing.length || offline
  $('pending').textContent = missing.length
    ? 'Waiting for ' +
      dateText(date) +
      ' results for ' +
      missing.map(label).join(' and ') +
      '. The numbers below are from earlier draws for these games.'
    : ''
}
async function refresh() {
  if (offline) {
    $('refresh').hidden = $('download').hidden = $('retry').hidden = true
    $('status').textContent = 'Offline · Through ' + dateText(draws[0].date)
    return
  }
  if ($('refresh').disabled) return
  lastChecked = Date.now()
  $('filterDate').max = $('date').max = today()
  $('refresh').disabled = $('retry').disabled = true
  $('status').textContent = 'Updating…'
  try {
    const sources = ['./results.json']
    if (window.location.hostname === 'briankelp.github.io')
      sources.unshift(
        'https://raw.githubusercontent.com/briankelp/panalobako/main/docs/results.json',
      )
    // Bust stale CDN entries, sharing one cache key per minute. If the
    // first copy is still missing a scheduled game, try the other copy.
    const archives = []
    for (const url of sources) {
      try {
        const response = await fetch(
          url + '?v=' + Math.floor(Date.now() / 60000),
          {
            cache: 'no-store',
            signal: AbortSignal.timeout(7500),
            credentials: 'omit',
          },
        )
        if (!response.ok) continue
        const rows = await response.json()
        if (!Array.isArray(rows) || !rows.length || !rows.every(validDraw))
          continue
        archives.unshift(...rows)
        if (!missingDraws(rows).missing.length) break
      } catch {}
    }
    if (!archives.length) throw Error('Archive unavailable')
    const old = getDraw()
    merge(archives)
    if (untouched) selectLatest()
    try {
      localStorage.setItem('pcso-draws', JSON.stringify(draws))
    } catch {}
    renderDraws()
    if (old?.numbers.join() !== getDraw()?.numbers.join()) {
      const auto =
        pendingTicket &&
        !$('review').hidden &&
        !$('check').disabled &&
        getDraw()
      update(true)
      if (auto) submit()
    }
    $('status').textContent =
      'Through ' + dateText(draws[0].date) + ' · Checked ' + checkTime()
  } catch {
    $('status').textContent =
      'Refresh failed · Saved through ' + dateText(draws[0].date)
  } finally {
    showFreshness()
    $('refresh').disabled = $('retry').disabled = false
  }
}
if (!offline) {
  const onReturn = () => {
    if (!document.hidden && Date.now() - lastChecked > 60000) refresh()
  }
  document.addEventListener('visibilitychange', onReturn)
  window.addEventListener('online', onReturn)
  window.addEventListener('pageshow', onReturn)
  window.setInterval(() => {
    if (document.hidden) return
    const waiting = missingDraws(draws).missing.length || pendingTicket
    if (Date.now() - lastChecked >= (waiting ? 5 : 30) * 60000) refresh()
  }, 60000)
}
function clearOutcome() {
  pendingTicket = false
  $('reviewTitle').textContent = $('preview').hidden
    ? 'Enter numbers'
    : 'Review ticket'
  $('resultActions').hidden = true
  $('ticket').hidden = false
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
  $('retry').hidden = offline || !manual
  $('manual')
    .querySelectorAll('input')
    .forEach((i) => (i.disabled = !manual))
  if (!manual) return
  const scheduled = games[game].days.includes(new Date(date).getUTCDay())
  const days = games[game].days
    .map((n) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][n])
    .join(', ')
  const message = scheduled
    ? offline
      ? 'No saved result for this date.'
      : 'Waiting for this draw. The page checks for updates automatically.'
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
      const pasted = raw.split(/\r?\n/).filter((line) => line.trim())
      if (pasted.length > 1 && $('lines').contains(node)) {
        const batch = pasted.map((line) => line.match(/\d+/g) || [])
        if (
          batch.some(
            (line) => line.length !== 6 || line.some((n) => n.length > 2),
          )
        ) {
          $('error').textContent = 'Paste six numbers on each line.'
          return
        }
        if (batch.length > 26) {
          $('error').textContent = 'Paste up to 26 lines at once.'
          return
        }
        untouched = false
        clearOutcome()
        batch[0].forEach((n, i) => (node.children[i].value = two(n)))
        for (const line of batch.slice(1)) addLine(line)
        return
      }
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
const lineName = (i) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1))
function labelLines() {
  Array.from($('lines').children).forEach((row, i) => {
    row.querySelector('.lineLabel').textContent = lineName(i)
    row
      .querySelectorAll('input')
      .forEach((el, j) =>
        el.setAttribute(
          'aria-label',
          'Line ' + lineName(i) + ' number ' + (j + 1),
        ),
      )
    row
      .querySelector('button')
      ?.setAttribute('aria-label', 'Remove line ' + lineName(i))
  })
}
function addLine(numbers) {
  const row = document.createElement('div')
  row.className = 'play'
  const group = document.createElement('div')
  group.className = 'boxes'
  const name = lineName($('lines').childElementCount)
  boxes(group, 'Line ' + name, numbers)
  const tag = document.createElement('span')
  tag.className = 'lineLabel'
  tag.textContent = name
  row.append(tag, group)
  if ($('lines').childElementCount) {
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'plain'
    remove.setAttribute('aria-label', 'Remove line ' + name)
    remove.innerHTML = icon('close')
    remove.onclick = () => {
      row.remove()
      labelLines()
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
  if (!rows.length) addLine()
  else rows.forEach(addLine)
}
function values(group) {
  return [...group.children].map((i) => Number(i.value))
}
function submit(e) {
  e?.preventDefault()
  clearOutcome()
  const game = currentGame(),
    date = $('date').value
  const lines = [...$('lines').querySelectorAll('.boxes')].map(values)
  const bad = lines.findIndex((line) => !validLine(game, line))
  if (bad >= 0) {
    $('error').textContent =
      'Line ' +
      lineName(bad) +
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
      lineName(i) +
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
  $('reviewTitle').textContent =
    lines.length + ' line' + (lines.length === 1 ? '' : 's') + ' checked'
  $('ticket').hidden = true
  $('resultActions').hidden = false
  report.hidden = false
  report.focus({ preventScroll: true })
  $('review').scrollIntoView({ block: 'start' })
}

if (!window.offlineDraws) {
  try {
    merge(JSON.parse(localStorage.getItem('pcso-draws') || '[]'))
  } catch {}
}
merge(window.offlineDraws || snapshot)
for (const game of Object.keys(games)) {
  $('game').add(new Option(label(game), game))
  $('filterGame').add(new Option(label(game), game))
}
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
  setLines()
  update(true)
}
$('refresh').onclick = $('retry').onclick = refresh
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
    $('check').disabled = busy
    $('draws').inert = busy
    if (busy) {
      $('preview').hidden = $('review').hidden = false
      clearOutcome()
      $('review').classList.add('busy')
      $('review').scrollIntoView({ block: 'start' })
    } else $('review').classList.remove('busy')
  },
  load(ticket) {
    $('preview').hidden = $('review').hidden = !ticket
    if (ticket) {
      $('game').value = ticket.game || ''
      $('date').value = ticket.date || ''
    } else {
      untouched = true
      $('game').value = '42'
      selectLatest()
    }
    setLines(ticket?.lines)
    update(true)
    if (
      ticket?.lines.length &&
      !ticket.uncertain &&
      !ticket.disputed &&
      !ticket.reduced &&
      !ticket.system &&
      ticket.date &&
      ticket.date <= today() &&
      ticket.lines.every((line) => validLine(currentGame(), line))
    ) {
      if (getDraw()) submit()
      else if (!offline) {
        pendingTicket = true
        if (Date.now() - lastChecked > 60000) refresh()
      }
    }
  },
})
