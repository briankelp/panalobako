import { readTicket, validLine } from './lotto.js'

// Keep print positions until both readers have finished. OCR may omit A
// while the digit detector omits B. Index-based merging then loses both.
export function textRows(blocks, scale, game) {
  const rows = []
  for (const block of blocks || [])
    for (const paragraph of block.paragraphs || []) {
      for (const { text, bbox } of paragraph.lines || []) {
        if (!bbox || !text) continue
        const [numbers] = readTicket(text).lines
        const letter = text
          .trim()
          .toUpperCase()
          .match(/^([A-F])(?:\s*[:.)-]|\s+)\s*(?=[O\d])/)
        const labelled = letter && (text.match(/\d/g) || []).length >= 6
        if (!numbers && !labelled) continue
        if (numbers && !validLine(game || 58, numbers)) continue
        rows.push({
          y: (bbox.y0 + bbox.y1) / (2 * scale),
          height: (bbox.y1 - bbox.y0) / scale,
          label: labelled ? letter[1].charCodeAt(0) - 65 : null,
          numbers,
        })
      }
    }
  return rows.sort((a, b) => a.y - b.y)
}

export function mergeTicketRows(candidates, text, game) {
  const rows = candidates.map((r) => ({
    ...r,
    numbers:
      r.score > 0.9 && validLine(game || 58, r.numbers) ? r.numbers : null,
  }))
  let disputed = false,
    uncertain = false
  for (const reading of text) {
    const nearest = rows
      .filter(
        (r) =>
          !r.matched &&
          Math.abs(r.y - reading.y) < Math.max(r.height, reading.height) * 0.67,
      )
      .sort((a, b) => Math.abs(a.y - reading.y) - Math.abs(b.y - reading.y))[0]
    if (!nearest) {
      rows.push({ ...reading, matched: true })
      continue
    }
    nearest.matched = true
    nearest.label = reading.label
    if (!nearest.numbers) nearest.numbers = reading.numbers
    else if (
      reading.numbers &&
      nearest.numbers.join() !== reading.numbers.join()
    ) {
      disputed = true
      nearest.numbers = nearest.numbers.map((n, i) =>
        n === reading.numbers[i] ? n : null,
      )
    }
  }
  const lines = []
  for (const row of rows.sort((a, b) => a.y - b.y)) {
    // A visible B or C marker proves that earlier plays belong here.
    // Reserve their slots for review if neither reader could recover them.
    if (row.label != null) {
      if (row.label < lines.length) uncertain = true
      while (row.label > lines.length) lines.push(Array(6).fill(null))
    }
    lines.push(row.numbers || Array(6).fill(null))
  }
  return {
    lines,
    disputed,
    uncertain,
    incomplete: lines.some((line) => line.includes(null)),
  }
}
