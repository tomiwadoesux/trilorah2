import { readingPosition, readingSignals, type ReadingRow } from '../../shared/readingEvidence'
import { alreadyShowing, type VersePreview } from './verseDelivery'
import type { RecognitionCandidate } from './suggestionTracker'

/** Search the entire detected section but stage just its best-supported
 * verse. Add neighbours only for fresh, distinct evidence across the seam.
 * For a named title alone, offer the opening of the reading. Keep a
 * description at section level if the edition supplies no closer wording.
 * Explicit references and operator-selected ranges never pass through here. */
export function focusPassage(candidate: RecognitionCandidate, rows: ReadingRow[], heard: string): RecognitionCandidate {
  const signals = readingSignals(rows, heard)
  const first = signals[0]
  if (!first && candidate.source === 'passage') return candidate
  let start = first?.verse ?? candidate.verse
  let end = start
  if (first) {
    const detail = new Set(first.detail)
    for (const hit of signals.slice(1)) {
      if (end - start >= 2) break
      if (hit.verse !== start - 1 && hit.verse !== end + 1) continue
      if (![...hit.detail].some(word => !detail.has(word))) continue
      for (const word of hit.detail) detail.add(word)
      start = Math.min(start, hit.verse)
      end = Math.max(end, hit.verse)
    }
  }
  return { ...candidate, verse: start, endVerse: end > start ? end : null }
}

/** Reading speech can refresh context, never create a new suggestion.
 * The wall stays authoritative while a different preview is waiting. */
export class ReadingContext {
  private preview: VersePreview | null = null
  private until = 0
  private lastMatch: { reading: VersePreview; at: number } | null = null

  stage(preview: VersePreview | null, now = Date.now()) {
    this.preview = preview
    this.until = now + 90_000
    this.lastMatch = null
  }

  observe(text: string, live: VersePreview | null, now = Date.now()) {
    for (const reading of this.readings(live, now)) {
      const verse = readingPosition(reading.verses, text)
      if (!verse) continue
      if (reading === this.preview) this.until = now + 90_000
      this.lastMatch = { reading, at: now }
      return { reading, verse }
    }
    return null
  }

  /** Let commentary breathe after a match. A new numbered call or
   * distinctive quotation still has priority. */
  discussing(live: VersePreview | null, now = Date.now()) {
    const match = this.lastMatch
    return !!match && now - match.at < 45_000 && (match.reading === live || match.reading === this.preview)
  }

  covers(candidate: RecognitionCandidate, live: VersePreview | null, now = Date.now()) {
    return this.readings(live, now).some(reading => {
      if (alreadyShowing(reading, candidate)) return true
      // A broader story title must not replace a verse from that story.
      return candidate.source !== 'quote' && reading.book === candidate.book && reading.chapter === candidate.chapter &&
        candidate.verse <= (reading.endVerse ?? reading.verse) && (candidate.endVerse ?? candidate.verse) >= reading.verse
    })
  }

  private readings(live: VersePreview | null, now: number) {
    const readings = live ? [live] : []
    if (this.preview && now < this.until) readings.push(this.preview)
    return readings
  }
}
