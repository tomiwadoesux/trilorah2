import { describe, expect, it } from 'vitest'
import { VerseNumberTracker, verseGrammar } from './verseNumbers'

describe('offline verse number listener', () => {
  it('includes a path for unrelated speech and covers compound verse numbers', () => {
    const grammar = verseGrammar()
    expect(grammar).toContain('[unk]')
    expect(grammar).toContain('verse twenty nine')
    expect(grammar).toContain('in verse ninety nine')
    expect(new Set(grammar).size).toBe(199)
  })
  it('drops changing numbers, confirms a stable one, and reports the repeat once', () => {
    const tracker = new VerseNumberTracker()
    const cue = (text: string, ms: number) => tracker.update(text, false, ms)
    expect(cue('[unk] verse one', 0)).toBeUndefined()
    expect(cue('[unk] verse twenty', 256)).toBeUndefined()
    expect(cue('[unk] verse twenty', 512)).toBeUndefined()
    expect(cue('[unk] verse twenty nine', 768)).toBeUndefined()
    expect(cue('[unk] verse twenty nine', 1024)).toEqual({ verse: 29, evidence: 'single' })
    expect(cue('[unk] verse twenty nine in verse', 1280)).toEqual({ verse: 29, evidence: 'repeat' })
    expect(tracker.update('verse twenty nine in verse twenty nine', false, 2048)).toEqual({ verse: 29, evidence: 'pair' })
    expect(tracker.update('verse twenty nine in verse twenty nine', true, 2304)).toBeUndefined()
    expect(cue('verse twenty nine', 9000)).toBeUndefined()
  })
  it('rejects an already conflicting second number', () => {
    const tracker = new VerseNumberTracker()
    tracker.update('verse six', false, 0)
    expect(tracker.update('verse six in verse seven', true, 512)).toBeUndefined()
  })
  it.each([0.42, 0.99])('checks every score in an isolated final with confidence %d', conf => {
    const tracker = new VerseNumberTracker()
    const phrase = '[unk] verse five'
    tracker.update(phrase, false, 0)
    expect(tracker.update(phrase, false, 256)?.evidence).toBe('single')
    const scores = [{ conf: 0.25 }, { conf }, { conf: 1 }]
    expect(tracker.update(phrase, true, 1024, scores)?.evidence).toBe(conf > 0.95 ? 'isolated' : undefined)
  })
  it('keeps the leading chapter separate from the verse when the range cue sounds like two', () => {
    const tracker = new VerseNumberTracker()
    tracker.update('twenty five verse twenty nine', false, 0)
    expect(tracker.update('twenty five verse twenty nine two verse', false, 512))
      .toEqual({ chapter: 25, verse: 29, evidence: 'single' })
    expect(tracker.update('twenty five verse twenty nine two verse thirty [unk]', true, 1024))
      .toEqual({ chapter: 25, verse: 29, endVerse: 30, evidence: 'single' })
  })
  it('closes a round ten at a repeated cue and recognizes a matching last digit', () => {
    const a = new VerseNumberTracker()
    a.update('verse thirty', false, 0)
    expect(a.update('verse thirty in verse', true, 512)).toEqual({ verse: 30, evidence: 'repeat' })
    a.update('[unk] one in verse thirty one', false, 912)
    expect(a.update('[unk] one in verse thirty one', false, 1168)).toEqual({ verse: 31, evidence: 'unitEcho' })
  })
  it.each(['twenty nine', 'verse [unk] one', '[unk] verse', 'verse one ten nine', 'in twenty six'])(
    'does not turn "%s" into a command', text => {
      const tracker = new VerseNumberTracker()
      tracker.update(text, false, 100)
      expect(tracker.update(text, true, 1100)).toBeUndefined()
    })
})
