/** Measure the quote matcher on each ambiguous opening and then its continuation. */
import fs from 'node:fs'
import { createInterface } from 'node:readline'
import { loadLocalIndex } from './local-index'
import { QuoteMatcher } from '../../electron/engine/quoteMatcher'
import type { mine } from './mine'

async function replay() {
  const input = process.argv[2]
  if (!input) throw Error('Provide the JSONL created by build-seeds.ts')
  const matcher = new QuoteMatcher()
  if (!loadLocalIndex(matcher)) throw Error('Quote index unavailable')
  const result = { pairs: 0, earlyGuesses: 0, correct: 0, wrong: 0, silent: 0 }
  const openings = new Map<string, string | undefined>()
  const errors: unknown[] = []
  const latencies: number[] = []
  for await (const line of createInterface({ input: fs.createReadStream(input), crlfDelay: Infinity })) {
    const { opening, continuation, source }: ReturnType<typeof mine>['seeds'][number] = JSON.parse(line)
    // Every completed quote starts with the same six-word ambiguity, and
    // a fresh session. Cache identical openings for the summary only.
    matcher.reset()
    matcher.updateTranscript(opening, false)
    const first = matcher.findQuotedVerse()?.ref
    openings.set(opening, first)
    if (first) result.earlyGuesses++
    const start = performance.now()
    matcher.updateTranscript(opening + ' ' + continuation, true)
    const final = matcher.findQuotedVerse()?.ref
    latencies.push(performance.now() - start)
    result.pairs++
    if (!final) result.silent++
    else if (final === source.ref) result.correct++
    else result.wrong++
    if ((first || (final && final !== source.ref)) && errors.length < 10) {
      errors.push({ opening, continuation, expected: source.ref, first, final })
    }
    if (result.pairs % 2000 === 0) console.error(result.pairs + ' cases')
  }
  if (!result.pairs) throw Error('No examples supplied')
  latencies.sort((a, b) => a - b)
  const percentile = (p: number) => +latencies[Math.ceil(latencies.length * p) - 1].toFixed(2)
  console.log(JSON.stringify({ ...result, distinctOpenings: openings.size,
    distinctEarlyGuesses: [...openings.values()].filter(Boolean).length,
    finalMatcherMs: { median: percentile(0.5), p95: percentile(0.95) }, errors }, null, 2))
}
void replay()
