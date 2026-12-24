import { verseToText } from './scriptureText'
import { separateHan } from './serviceLanguage'

/** Locate words *inside an already identified reading*. This must never
 * select a book or chapter, publish text, or navigate the projector. */
export type ReadingRow = { verse: number; text: string }

const common = new Set(('the and for not but him his her them their they with have hath this that these those ' +
  'there from said says unto lord god jesus christ then shall will was were you your let say into who which ' +
  'come now all what our are she man when how why here only just').split(' '))

function words(text: string): string[] {
  return separateHan(verseToText(text).toLowerCase().normalize('NFC')).replace(/['’]/g, '')
    .match(/[\p{L}\p{M}]+/gu) ?? []
}

/** A few ordered signals, including missed words on either side. A repeated
 * noun or a string of connective words carries no weight on its own. */
export function readingSignals(rows: readonly ReadingRow[], text: string) {
  const heard = words(text).slice(-48)
  const content = new Set(heard.filter(word => word.length > 2 && !common.has(word)))
  if (content.size < 2) return []
  return rows.flatMap(row => {
    const target = words(row.text)
    let best = 0
    let detail = new Set<string>()
    for (let i = 0; i < heard.length; i++) {
      for (let j = target.indexOf(heard[i]); j >= 0; j = target.indexOf(heard[i], j + 1)) {
        let at = j
        let hits = 0
        let gaps = 0
        const matched = new Set<string>()
        for (let k = i; k < heard.length && at < target.length && gaps <= 3; k++) {
          const word = heard[k]
          const pos = target.indexOf(word, at)
          if (pos < 0 || pos - at > 2) { gaps++; continue }
          gaps += pos - at
          if (gaps > 3) break
          at = pos + 1
          hits++
          if (content.has(word)) matched.add(word)
          if (hits < 3 || matched.size < 2) continue
          const score = hits + matched.size * 2 - gaps * 0.5
          if (score > best) { best = score; detail = new Set(matched) }
        }
      }
    }
    return best ? [{ verse: row.verse, score: best, detail }] : []
  }).sort((a, b) => b.score - a.score)
}

export function readingPosition(rows: readonly ReadingRow[], text: string): number | undefined {
  const [first, other] = readingSignals(rows, text)
  return first && (!other || first.score > other.score + 1) ? first.verse : undefined
}
