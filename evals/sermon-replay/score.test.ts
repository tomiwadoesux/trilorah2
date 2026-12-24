import { describe, expect, it } from 'vitest'
import { median, nigeriaScore, paired, score, summary } from './score.cjs'

describe('real sermon preview scoring', () => {
  it('does not count a wrong endpoint or a two-second delay as a fast hit', () => {
    const result = nigeriaScore({ previews: [
      [11200, 'Psalms 30:4', 45, 'reference'],
      [13100, 'Psalms 30:4', 5, 'reference'],
      [166499, 'John 11:25', 25, 'reference'],
    ] })
    expect(result.under2s).toBe(1)
    expect(result.results[0]).toMatchObject({ delayMs: 2000, under2s: false, completeRange: true })
  })
  it('counts the live Nigerian calls once, tracks the source, and checks the complete range', () => {
    const result = nigeriaScore({ previews: [
      [11000, 'Psalms 30:4', 4, 'reference'],
      [12200, 'Psalms 30:4', 5, 'reference'],
      [164500, 'John 11:25', 25, 'quote'],
      [351000, 'Isaiah 40:29', 29, 'reference'],
      [643000, 'Jeremiah 33:6', 6, 'reference'],
    ] })
    expect(result).toMatchObject({ named: 2, followUps: 1, ranges: 1, medianMs: 0 })
    expect(result.results[1]).toMatchObject({ source: 'quote', delayMs: 0 })
  })
  it('counts the first named call once and excludes standalone verse numbers', () => {
    const rows = score({ previews: [
      [124370, 'John 6:65', 65],
      [141000, '1 Corinthians 12:3', 3],
      [154260, '1 Corinthians 12:3', 3]
    ] })
    expect(summary(rows)).toMatchObject({ targets: 17, timely: 1, within8s: 1, medianMs: 5200 })
  })

  it('keeps a late catch separate, even if the next call repeats the passage', () => {
    const rows = score({ previews: [
      [222638, '1 Thessalonians 1:4', 6],
      [345780, 'Acts 6:3', 3],
      [346350, 'Acts 6:5', 5]
    ] })
    expect(summary(rows)).toMatchObject({ timely: 1, within8s: 3, ranges: 0, medianMs: 2480 })
  })

  it('requires the exact starting verse, scores range completion separately and ignores duplicates', () => {
    const rows = score({ previews: [
      [18500, 'Hebrews 12:1', 1],
      [18550, 'Hebrews 12:1', 1],
      [67320, 'Jeremiah 1:1', 19],
      [75260, '2 Corinthians 1:15', 16],
      [255760, '1 Corinthians 12:12', 13]
    ] })
    expect(summary(rows)).toMatchObject({ timely: 2, within8s: 2, ranges: 1, totalRanges: 4 })
  })

  it('excludes earlier quotes and detections more than eight seconds later', () => {
    const rows = score({ previews: [
      [277140, '1 Corinthians 12:12', 12, 'quote'],
      [292070, '1 Peter 2:24', 24, 'quote']
    ] })
    expect(summary(rows)).toMatchObject({ within8s: 0, medianMs: null })
    expect(median([3000, 2000, 1000, 4000])).toBe(2500)
  })

  it('compares speed only on destinations both runs found', () => {
    const first = score({ previews: [[18000, 'Hebrews 12:1', 1], [107000, 'John 6:63', 63]] })
    const second = score({ previews: [[109000, 'John 6:63', 63], [137000, '1 Corinthians 12:3', 3]] })
    expect(paired(first, second)).toEqual({ count: 1, firstMedianMs: 900, secondMedianMs: 2900, firstFaster: 1 })
  })
})
