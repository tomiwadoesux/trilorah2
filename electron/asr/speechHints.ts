import { bookIdMap } from '../data/books'
import type { PersistedRun, RunSegment } from '../../shared/operatorRun'
import { EN_NUMBER_WORDS } from '../../shared/spokenNumbers'

const books = Object.keys(bookIdMap).map(name => name.replace(/^([123]) /, (_, n) => ['', 'First ', 'Second ', 'Third '][Number(n)]))
const bibleTerms = [...books, 'Psalm', 'Mephibosheth', 'Nebuchadnezzar', 'Gethsemane', 'Melchizedek', 'Zerubbabel', 'Bethlehem', 'Jerusalem']
// Bias the language around a number, never a list of possible values. Short
// number keyterms can cause the decoder to invent an address during a pause.
const referenceCues = ['chapter', 'verse', 'verses', 'in verse', 'at verse', 'from verse', 'to verse', 'looking at', 'look at']

function compact(terms: string[], limit: number) {
  const result: string[] = []
  const seen = new Set<string>()
  for (const value of terms) {
    const term = value.replace(/[^\p{L}\p{M}\p{N} ’'-]/gu, ' ').replace(/\s+/g, ' ').trim()
    if (!term || term.length > 60 || seen.has(term.toLowerCase())) continue
    seen.add(term.toLowerCase())
    result.push(term)
    if (result.length >= limit) break
  }
  return result
}

const skipReadingWords = new Set([
  ...Object.keys(EN_NUMBER_WORDS), 'thousand', 'million', 'first', 'second', 'third',
  'chapter', 'chapters', 'verse', 'verses', 'next', 'previous', 'back', 'forward', 'slide', 'clear',
])

// The native setter replaces the entire list. Keep every service term, then
// add a few distinctive words from the current reading. Never bias a number
// or a navigation cue just because it appears in the projected text.
export function readingKeyterms(service: string[], hints: string[]) {
  if (!hints.length) return service.join(',')
  const known = new Set(service.map(term => term.toLowerCase()))
  const extra: string[] = []
  for (const term of compact(hints, 48)) {
    const key = term.toLowerCase()
    if (known.has(key) || !/\p{L}{4,}/u.test(term) || /\p{N}/u.test(term)) continue
    const words = key.split(/[ ’'-]+/)
    if (words.length > 4 || words.some(word => skipReadingWords.has(word))) continue
    extra.push(term)
    if (extra.length === 12) break
  }
  return [...service, ...extra].join(',')
}

// Only names and selected vocabulary go to the optional online service.
// Keep the run sheet, passages and notes local.
export function speechHints(vocabulary: string[], run: PersistedRun | RunSegment[] | null, notes: unknown, english: boolean, planned: string[] = []) {
  const extra: string[] = []
  const names = (text: unknown) => {
    if (typeof text !== 'string' || extra.length >= 256) return
    extra.push(...(text.slice(0, 2000).match(/\b\p{Lu}[\p{Ll}’'-]{4,}/gu) ?? []))
  }
  // Put the service's passages first, keeping reference text local.
  for (const ref of planned.slice(0, 12)) if (typeof ref === 'string') {
    names(ref)
    extra.push(ref.replace(/(\d):(\d)/g, '$1 verse $2'))
  }
  const segments = Array.isArray(run) ? run : run?.segments
  if (Array.isArray(segments)) for (const segment of segments) {
    if (!Array.isArray(segment?.items)) continue
    for (const item of segment.items) {
      if (item?.source !== 'note' && item?.source !== 'scripture') continue
      names(item.label)
      names(item.title)
      names(item.quote)
      if (Array.isArray(item.lines)) item.lines.forEach(names)
    }
  }
  if (notes && typeof notes === 'object') {
    const data = notes as Record<string, unknown>
    names(data.title)
    names(data.theme)
    for (const list of [data.points, data.definitions]) {
      if (Array.isArray(list)) for (const entry of list) { names(entry?.title); names(entry?.content); names(entry?.term) }
    }
  }
  const base = [...(english ? bibleTerms : []), ...compact(vocabulary, 36)]
  // Bound custom terms conservatively within Nova-3's 500-token limit.
  let budget = 260
  const cloud = compact(base, 110).filter(term => {
    if (english && bibleTerms.includes(term)) return true
    const cost = Buffer.byteLength(term) + 1
    if (cost > budget) return false
    budget -= cost
    return true
  })
  return { cloud, local: compact([...base, ...extra, ...(english ? referenceCues : [])], 140) }
}
