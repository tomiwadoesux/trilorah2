/** Replay a balanced sample from installed English wordings without saving verse text.
 * Run from the repository root with node --import tsx. Pass a different integer
 * seed for another set of references, or --base for the two-edition index. */
import { DatabaseSync } from 'node:sqlite'
import { bookNames } from '../../electron/data/books'
import { QuoteMatcher } from '../../electron/engine/quoteMatcher'
import controls from '../recognition/allusions.json'

const editions = ['KJV', 'BSB', 'NKJV', 'NLT', 'WEB', 'ASV', 'BBE']
const seed = Number(process.argv.slice(2).find(arg => !arg.startsWith('--')) ?? 20261222)
if (!Number.isSafeInteger(seed)) throw Error('Supply an integer seed')
let state = seed
function random(n: number) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return Math.floor(state / 4294967296 * n)
}

type Sample = { ref: string; words: string[]; edition: string }
type Coordinate = { book: number; chapter: number; verse: number }
function sample(db: DatabaseSync, matcher: QuoteMatcher) {
  const books: Coordinate[][] = Array.from({ length: 66 }, () => [])
  const rows = db.prepare(`SELECT Book AS book, Chapter AS chapter, Versecount AS verse, verse AS text
    FROM bible WHERE Version='KJV' ORDER BY Book, Chapter, Versecount`)
  for (const row of rows.iterate() as Iterable<Coordinate & { text: string }>) {
    if (matcher.normalizeText(row.text).length >= 12) books[row.book].push(row)
  }
  const lookup = db.prepare('SELECT Version AS edition, verse AS text FROM bible WHERE Book=? AND Chapter=? AND Versecount=?')
  const result = new Map(editions.map(key => [key, [] as Sample[]]))
  for (const choices of books) {
    for (;;) {
      if (!choices.length) throw Error('Need all seven local editions in every book')
      const [{ book, chapter, verse }] = choices.splice(random(choices.length), 1)
      // Select only shared coordinates. The default seed avoids these exceptions.
      if ((book === 18 && chapter === 76) || (book === 63 && verse === 14)) continue
      const versions = lookup.all(book, chapter, verse).filter(row => result.has(String(row.edition)))
        .map(row => ({ edition: String(row.edition), words: matcher.normalizeText(String(row.text)) }))
      if (versions.length !== editions.length || versions.some(row => row.words.length < 12)) continue
      const position = random(10_000) / 10_000
      for (const { words, edition } of versions) {
        const i = Math.floor((words.length - 11) * position)
        result.get(edition)!.push({ edition, ref: bookNames[book] + ' ' + chapter + ':' + verse, words: words.slice(i, i + 12) })
      }
      break
    }
  }
  return [...result.values()].flat()
}

const db = new DatabaseSync('bible.db', { readOnly: true })
const matcher = new QuoteMatcher()
const start = performance.now()
if (!matcher.loadIndex(process.argv.includes('--base') ? null : db)) throw Error('Quote matcher unavailable')
const startupMs = Math.round(performance.now() - start)
const excerpts = sample(db, matcher)
db.close()
const omissions = excerpts.map(({ words, ...row }) => {
  const copy = [...words]
  copy.splice(2 + random(8), 1)
  return { ...row, words: copy }
})
const negatives = [...controls.notScripture, ...controls.freshPlainTalk, ...controls.freshBibleFlavoured, ...controls.everydayStories]
function recognize(text: string) {
  matcher.reset()
  matcher.updateTranscript(text, true)
  return matcher.findQuotedVerse()?.ref
}
function measure(rows: Sample[]) {
  const times: number[] = []
  let correct = 0, wrong = 0
  const byEdition: Record<string, number> = Object.fromEntries(editions.map(code => [code, 0]))
  for (const { ref, words, edition } of rows) {
    const begin = performance.now()
    const hit = recognize(words.join(' '))
    times.push(performance.now() - begin)
    if (hit === ref) { correct++; byEdition[edition]++ }
    else if (hit) wrong++
  }
  times.sort((a, b) => a - b)
  const ms = (q: number) => +times[Math.ceil(times.length * q) - 1].toFixed(2)
  return { correct, wrong, silent: rows.length - correct - wrong, byEdition, medianMs: ms(.5), p95Ms: ms(.95) }
}
console.log(JSON.stringify({
  seed, wordings: matcher.verses.length, startupMs, total: excerpts.length,
  clean: measure(excerpts), omission: measure(omissions),
  controls: negatives.length, falseTriggers: negatives.filter(text => recognize(text)).length,
}))
