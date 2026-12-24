import { describe, expect, it } from 'vitest'
import { calls, compare, controls, scorePaired } from './nigeria-paired.cjs'

type Preview = [number, string, number, string]
const replay = (...previews: Preview[]) => scorePaired({ previews })

describe('the paired Nigerian sermon replay', () => {
  it('keeps all calls, the verse-only follow-ups, and each new spoken range end on the joined clock', () => {
    expect(calls).toHaveLength(19)
    expect(controls).toHaveLength(4)
    expect(calls.filter((c: { endVerse?: number }) => c.endVerse).map((c: { lastMs: number }) => c.lastMs))
      .toEqual([6650, 27750, 47050, 176450, 205900])
    const run = replay(...calls.map((c: { firstMs: number; lastMs: number; ref: string; endVerse?: number }): Preview =>
      [c.lastMs + 900, c.ref, c.endVerse ?? Number(c.ref.split(':')[1]), 'reference']))
    expect(run.complete).toMatchObject({ targets: 19, under2s: 19, medianMs: 900 })
    expect(run.followUps).toMatchObject({ targets: 4, under2s: 4 })
    expect(run.first.under2s).toBe(17) // The second number was still being spoken.
    expect(run.incorrectPreviews).toBe(0)
  })

  it('rejects early endings and wrong endpoints, and keeps starts, extensions and repeats separate', () => {
    const run = replay(
      [46000, 'Mark 5:25', 34, 'reference'],
      [46200, 'Mark 5:25', 30, 'reference'],
      [46300, 'Mark 5:25', 25, 'reference'],
      [49050, 'Mark 5:25', 34, 'reference'],
      [49200, 'Mark 5:25', 34, 'reference'],
      [49400, 'Mark 5:25', 25, 'reference'])
    expect(run).toMatchObject({ incorrectPreviews: 2, duplicates: 1, counts: { 'reopened-start': 1 } })
    expect(run.first.under2s).toBe(1)
    expect(run.complete).toMatchObject({ within8s: 1, under2s: 0 })
    expect(run.results[3]).toMatchObject({ firstDelayMs: 350, completeDelayMs: 2000 })
  })

  it('does not reward guessing right between two incorrect suggestions', () => {
    const run = replay([195096, 'Mark 6:13', 13, 'reference'], [195701, 'Mark 6:31', 31, 'reference'],
      [196285, 'John 1:31', 31, 'reference'])
    expect(run.complete.under2s).toBe(1)
    expect(run.cleanUnder2s).toBe(0)
    expect(run.incorrectPreviews).toBe(2)
  })

  it('retains extra commentary previews even when the earlier call was correct', () => {
    const run = replay(
      [29000, 'John 11:39', 45, 'reference'],
      [38400, 'John 11:38', 44, 'named'],
      [215000, 'Genesis 25:31', 31, 'navigation'])
    expect(run.complete.within8s).toBe(1)
    expect(run.incorrectPreviews).toBe(2)
    expect(run.controls.map((c: { previewCount: number }) => c.previewCount)).toEqual([1, 0, 0, 1])
  })

  it('closes an earlier call on a spoken correction and compares only common hits', () => {
    const before = replay([148000, 'Psalms 36:1', 1, 'reference'], [152000, 'Psalms 34:1', 1, 'quote'])
    const after = replay([151800, 'Psalms 36:1', 1, 'reference'], [152500, 'Psalms 34:1', 1, 'quote'])
    expect(after.incorrectPreviews).toBe(1)
    expect(compare(before, after, 'completeDelayMs')).toMatchObject({
      commonHits: 1, slower: 1, lost: ['Psalms 36:1'], gained: []
    })
  })
})
