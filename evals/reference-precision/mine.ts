/** Keep the original KJV/BSB seed set stable across changes to the live quote index. */
import fs from 'node:fs'
import { QuoteMatcher, isQuoteLeadIn } from '../../electron/engine/quoteMatcher'
import bsb from '../../electron/data/passages/bsb-sections.json'

export type Wording = { ref: string; version: string; words: string[] }
const width = 6

export function corpus(): Wording[] {
  const matcher = new QuoteMatcher()
  const kjv: { ref: string; rawWords: string[] }[] = JSON.parse(fs.readFileSync('electron/data/bible_index.json', 'utf8'))
  const rows = kjv.map(v => ({ ref: v.ref, version: 'KJV', words: v.rawWords }))
  for (const section of bsb.sections) for (const v of section.verses) {
    rows.push({ ref: section.book + ' ' + section.chapter + ':' + v.verse, version: 'BSB', words: matcher.normalizeText(v.text) })
  }
  return rows
}

export function countReferences(rows: Wording[], phrase: string): number {
  const needle = ' ' + phrase + ' '
  return new Set(rows.filter(row => (' ' + row.words.join(' ') + ' ').includes(needle)).map(row => row.ref)).size
}

/** Group every six-word window, including windows in the middle of a verse.
 * Count canonical references, not editions. A competing source is a candidate
 * for review, never an automatic claim that a parallel passage is wrong. */
export function mine(rows: Wording[]) {
  const groups = new Map<string, number | number[]>()
  // A single number per occurrence avoids millions of small objects.
  const stride = rows.reduce((n, row) => Math.max(n, row.words.length), width)
  rows.forEach(({ words }, row) => {
    for (let i = 0; i + width <= words.length; i++) {
      const phrase = words.slice(i, i + width).join(' ')
      const prev = groups.get(phrase)
      const pos = row * stride + i
      if (prev === undefined) groups.set(phrase, pos)
      else if (typeof prev === 'number') groups.set(phrase, [prev, pos])
      else prev.push(pos)
    }
  })
  const rowAt = (pos: number) => rows[Math.floor(pos / stride)]
  const tail = (pos: number) => rowAt(pos).words.slice(pos % stride + width, pos % stride + width + 10)
  const candidate = (pos: number) => {
    const row = rowAt(pos)
    return { ref: row.ref, version: row.version, normalized: row.words.join(' ') }
  }
  const seen = new Set<string>()
  const seeds = []
  let shared = 0
  for (const [opening, positions] of groups) {
    if (typeof positions === 'number') continue
    const references = new Set(positions.map(p => rowAt(p).ref))
    if (references.size < 2) continue
    shared++
    for (const pos of positions) {
      const ref = rowAt(pos).ref
      if (seen.has(ref)) continue
      const finish = tail(pos)
      if (finish.length < 4 || isQuoteLeadIn(opening + ' ' + finish.join(' '))) continue
      let closest = -1, rival = -1
      for (const other of positions) {
        if (rowAt(other).ref === ref) continue
        const next = tail(other)
        let common = 0
        while (common < finish.length && finish[common] === next[common]) common++
        if (common > closest) { closest = common; rival = other }
        if (closest === finish.length) break
      }
      if (rival < 0 || closest === finish.length) continue
      seen.add(ref)
      seeds.push({
        opening, referencesAtOpening: references.size, continuation: finish.join(' '),
        firstUniqueWord: width + closest + 1, source: candidate(pos), rival: candidate(rival),
      })
    }
  }
  return { distinct: groups.size, shared, seeds }
}
