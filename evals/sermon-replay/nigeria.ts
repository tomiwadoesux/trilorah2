/** Replay timed Moonshine transcript events. Do not commit the private recording or transcript.
 * Use PCM positions for alignment. These are NOT elapsed microphone-to-preview latencies. */
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { SpokenReferenceResolver } from '../../electron/engine/referenceResolver'
import { QuoteMatcher } from '../../electron/engine/quoteMatcher'
import { DatabaseSync } from 'node:sqlite'
import { bookNames } from '../../electron/data/books'
import { createVerseLookup } from '../../electron/data/verseLookup'
import labels from './nigeria.json'

type Line = { kind: string; pcmMs: number; item: { text: string; isFinal: boolean } }
type Hit = { at: number; ref: string; end?: number | null }
const events = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(line => JSON.parse(line))
const start = events.find(e => ['ready', 'start'].includes(e.kind))?.item
assert.equal(start?.seconds, labels.recordedSeconds + labels.gapSeconds * labels.clips.length)
assert.equal(start.id ?? start.model, 'moonshine-small')
if (start.wavSha256) assert.equal(start.wavSha256, labels.replayWavSha256)
assert.ok(events.some(e => e.kind === 'done'), 'Incomplete recording')
const lines: Line[] = events.filter(e => e.kind === 'on-transcript-line')
assert.ok(lines.length)
const between = (start: number, end: number) => lines.filter(e => e.pcmMs >= start * 1000 && e.pcmMs < end * 1000)

// Reset between source clips. Maintain normal context inside each clip,
// including the time elapsed between a chapter and its verse follow-ups.
const db = new DatabaseSync('bible.db', { readOnly: true })
const codes = db.prepare('SELECT DISTINCT Version FROM bible').all().map(row => String(row.Version))
const { verseExists: exists, verseTexts } = createVerseLookup(db, codes)
const matcher = new QuoteMatcher()
assert.ok(matcher.loadIndex(db))
const refs: Hit[] = []
const invalid: Hit[] = []
const recovered: Hit[] = []
for (const clip of labels.clips) {
  matcher.reset()
  let at = 0
  const resolver = new SpokenReferenceResolver(r => {
    if (!r.chapter || !r.verse) return
    const hits = exists(r.book, r.chapter, r.verse) ? refs : invalid
    hits.push({ at, ref: r.book + ' ' + r.chapter + ':' + r.verse, end: r.endVerse })
  }, { now: () => 1_000_000 + at * 1000, verseExists: exists, verseTexts })
  for (const line of between(clip.offset, clip.offset + clip.end - clip.start + labels.gapSeconds)) {
    at = line.pcmMs / 1000
    const { text, isFinal } = line.item
    matcher.updateTranscript(text, isFinal)
    if (resolver.process(text, isFinal)) {
      matcher.clearBuffer()
      continue
    }
    if (!isFinal) continue
    const hit = matcher.findQuotedVerse()
    if (hit && (hit.matchedWords ?? 0) >= 7 && hit.confidence >= 0.85 &&
        resolver.confirmQuotation(bookNames[hit.bookId], hit.chapter, hit.verse, exists)) {
      recovered.push({ at, ref: hit.ref })
    }
  }
}
const calls = labels.calls.map(({ speaker, kind, at, ref, endVerse, repeat }) => {
  const hits = refs.filter(h => h.ref === ref && h.at >= at - .35 && h.at <= at + 8)
  return { speaker, kind, ref, at, first: hits[0]?.at ?? null,
    beforeRepeat: repeat ? hits.some(h => h.at < repeat) : null,
    fullRange: endVerse ? hits.some(h => h.end === endVerse) : null }
})

// Test the words alone. No chapter name, previous verse or resolver output
// is supplied. Count every different top suggestion, including wrong ones.
db.close()
const quotes = labels.quotes.map(({ speaker, ref, start, end }) => {
  matcher.reset()
  const hits = new Map<string, number>()
  for (const line of between(start, end + 1.5)) {
    matcher.updateTranscript(line.item.text, line.item.isFinal)
    const hit = matcher.findQuotedVerse()
    if (hit && !hits.has(hit.ref)) hits.set(hit.ref, line.pcmMs / 1000)
  }
  return { speaker, ref, start, end, first: hits.get(ref) ?? null, other: [...hits.keys()].filter(h => h !== ref) }
})
const report = (rows: { first: number | null }[]) => ({ hits: rows.filter(row => row.first !== null).length, count: rows.length })
console.log(JSON.stringify({
  named: report(calls.filter(c => c.kind === 'named')), followUps: report(calls.filter(c => c.kind === 'context')),
  quotations: report(quotes), quoteWindowsWithAnotherHit: quotes.filter(q => q.other.length).length,
  calls, quotes, emitted: refs, invalid, recovered,
}, null, 2))
