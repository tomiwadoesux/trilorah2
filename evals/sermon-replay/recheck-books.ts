/** Replay the exact hypotheses a synthetic fixture produced, at the
 * recorded timestamps. This isolates the resolver from variability in
 * speech decoding. It measures neither speed nor the renderer. */
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createVerseLookup } from '../../electron/data/verseLookup'
import { SpokenReferenceResolver } from '../../electron/engine/referenceResolver'

type Window = { ref: string | null; startMs: number }
const fixture = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const rows: Window[] = fixture.items
const lines = fs.readFileSync(process.argv[3], 'utf8').trim().split('\n').map(line => JSON.parse(line))
assert.equal(fixture.synthetic, true)
assert.equal(lines.find(e => e.kind === 'start')?.item.wavSha256, fixture.wavSha256)
assert.equal(lines.at(-1).kind, 'done')
const db = new DatabaseSync('bible.db', { readOnly: true })
const codes = db.prepare('SELECT DISTINCT Version FROM bible').all().map(row => String(row.Version))
const { verseExists, verseTexts } = createVerseLookup(db, codes)
let now = 0
let active = -1
const found = new Set<number>()
const unexpected: { ms: number; ref: string }[] = []
const chapters: { ms: number; ref: string }[] = []
const reading = { book: null as string | null, chapter: null as number | null, currentVerse: null as number | null, isRange: false }
const resolver = new SpokenReferenceResolver(hit => {
  const { book, chapter, verse, endVerse } = hit
  if (!chapter || !book) return
  if (!verse) {
    // A chapter without a verse can start a delayed preview in the app.
    chapters.push({ ms: now, ref: book + ' ' + chapter })
    return
  }
  const ref = book + ' ' + chapter + ':' + verse + (endVerse ? '-' + endVerse : '')
  if (ref === rows[active]?.ref) found.add(active)
  else unexpected.push({ ms: now, ref })
  if (verseExists(book, chapter, verse)) Object.assign(reading, { book, chapter, currentVerse: verse, isRange: !!endVerse })
}, { verseExists, verseTexts, now: () => 1_000_000 + now })
for (const { ms, item, kind } of lines) {
  if (ms == null) continue
  now = ms
  while (active + 1 < rows.length && rows[active + 1].startMs <= ms) active++
  if (kind === 'on-transcript-line') resolver.process(item.text.toLowerCase(), item.isFinal)
  if (kind === 'verse-number' && item.cue) resolver.processNumber(item.cue, reading)
  // Use only corroboration. The log does not record the catch-up guard.
  if (kind === 'book-cue' || kind === 'chapter-cue') resolver.processBookCue(item)
}
db.close()
const missing = rows.filter((w, i) => w.ref && !found.has(i)).map(w => w.ref)
console.log(JSON.stringify({ resolverOnly: true, recording: fixture.wavSha256, matched: found.size, missing, unexpected, chapters }, null, 2))
