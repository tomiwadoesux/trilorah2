// Only the preview timing and reference leave the local replay log.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { calls, clips, gapSeconds, replayWavSha256 } = require('./labels.json')
const last = clips.at(-1)
const seconds = last.offset + last.end - last.start + gapSeconds * 2

function readRun(filename, recording = null) {
  const events = fs.readFileSync(filename, 'utf8').trim().split('\n').map(line => JSON.parse(line))
  const start = events.find(e => e.kind === 'start')?.item
  const done = events.find(e => e.kind === 'done')?.item
  assert.ok(done && start, 'Replay did not finish')
  const length = recording ? recording.recordedSeconds + recording.gapSeconds * recording.clips.length : seconds
  assert.equal(start.seconds, length, 'Use the labelled replay')
  if (start.wavSha256 || recording) assert.equal(start.wavSha256, recording?.replayWavSha256 ?? replayWavSha256)
  assert.equal(done.frames, Math.ceil((length + 6) * 1000 / start.frameMs))
  const backlog = events.find(e => e.kind === 'backlog')?.item
  if (recording) {
    assert.equal(start.model, 'moonshine-small')
    assert.ok(backlog, 'Missing speech worker accounting')
    assert.equal(backlog.sent, done.frames * start.frameMs * 32)
    assert.equal(backlog.consumed, backlog.sent)
  }
  const previews = events.filter(e => e.kind === 'on-verse-preview' && !e.item.operatorPush)
    .map(({ ms, item }) => {
      const { book, chapter, verse, endVerse, source } = item
      assert.ok(ms != null && book && chapter && verse)
      return [ms, book + ' ' + chapter + ':' + verse, endVerse ?? verse, source ?? 'reference']
    })
  // These are provisional hypotheses. Never count them as operator
  // previews. Keep just addresses and timings for auditing disagreements.
  const hints = events.filter(e => e.kind === 'book-cue' || e.kind === 'chapter-cue')
  const errors = events.filter(e => e.kind === 'book-error').length
  const bookListener = hints.length || errors ? {
    errors,
    hints: hints.map(({ ms, item }) => ({
      ms, book: item.book, chapter: item.chapter,
      ...(item.verse && { verse: item.verse, endVerse: item.endVerse, evidence: item.evidence }),
      ...(item.crossLine && { crossLine: true })
    }))
  } : undefined
  const numbers = events.filter(e => e.kind === 'verse-number')
  const numberListener = numbers.length ? {
    ready: numbers.some(e => e.item.kind === 'ready'),
    errors: numbers.filter(e => e.item.kind === 'error').length,
    cues: numbers.filter(e => e.item.cue).map(e => [e.ms, e.item.cue.verse, e.item.cue.evidence])
  } : undefined
  return {
    model: start.model, frameMs: start.frameMs, frames: done.frames, ...(backlog && { backlog }),
    ...(numberListener && { numberListener }), ...(bookListener && { bookListener }),
    p99LagMs: Math.round(done.p99LagMs), maxLagMs: Math.round(done.maxLagMs), previews
  }
}

// Score the first actual desktop preview, separately identifying calls
// recovered from a quotation. Keep repeated calls in a single time window.
function nigeriaScore(run) {
  const labels = require('./nigeria.json')
  const results = labels.calls.map(({ speaker, kind, ref, at, endVerse }) => {
    const start = Math.round(at * 1000)
    const verse = Number(ref.split(':').at(-1))
    const hits = run.previews.filter(([ms, dest, end]) => dest === ref && ms >= start - 350 &&
      ms <= start + 8000 && (end == null || end === verse || end === endVerse))
    const first = hits[0]
    const full = endVerse && hits.find(p => p[2] === endVerse)
    return { speaker, kind, ref, delayMs: first ? Math.max(0, first[0] - start) : null,
      under2s: !!first && first[0] - start < 2000,
      source: first?.[3] ?? null, completeRange: endVerse ? !!full : null,
      rangeFromStartMs: full ? Math.max(0, full[0] - start) : null }
  })
  const hits = results.filter(r => r.delayMs !== null)
  return { named: hits.filter(r => r.kind === 'named').length, followUps: hits.filter(r => r.kind === 'context').length,
    under2s: hits.filter(r => r.under2s).length,
    ranges: hits.filter(r => r.completeRange).length, medianMs: median(hits.map(r => r.delayMs)), results }
}

// Stop the in-time metric when the next number is finished, even for a
// repeat. Separately count every first destination hit within eight seconds,
// including late previews and recoveries during a repeat.
function score({ previews }) {
  const seen = new Set()
  const result = []
  for (const [i, call] of calls.entries()) {
    const { at, ref, contextOnly, through } = call
    if (contextOnly || seen.has(ref)) continue
    seen.add(ref)
    const start = Math.round(at * 1000)
    const stop = start + 8000
    const deadline = Math.round((calls[i + 1]?.at ?? Infinity) * 1000)
    // Allow a small margin for estimated word endings. An unrelated quote
    // preview earlier in the recording cannot satisfy a later call.
    const hits = previews.filter(([ms, dest]) => dest === ref && ms >= start - 350 && ms <= stop)
    const ms = hits[0]?.[0]
    const delay = ms == null ? null : Math.max(0, ms - start)
    const timely = ms != null && ms < deadline
    const fullRange = through == null ? null : hits.some(([time, , end]) => time < deadline && end === through)
    const clip = clips.findLast(c => c.offset <= at)
    result.push({ clip: clip.id, ...call, delay, timely, fullRange })
  }
  return result
}

function median(values) {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2
}

function summary(rows) {
  const hits = rows.filter(r => r.delay != null)
  return {
    targets: rows.length,
    timely: rows.filter(r => r.timely).length,
    within2s: rows.filter(r => r.timely && r.delay <= 2000).length,
    within8s: hits.length,
    medianMs: median(hits.map(r => r.delay)),
    ranges: rows.filter(r => r.fullRange).length,
    totalRanges: rows.filter(r => r.through).length
  }
}

function paired(first, second) {
  const shared = first.map((r, i) => [r.delay, second[i].delay]).filter(([a, b]) => a != null && b != null)
  return {
    count: shared.length,
    firstMedianMs: median(shared.map(([a]) => a)),
    secondMedianMs: median(shared.map(([, b]) => b)),
    firstFaster: shared.filter(([a, b]) => a < b).length
  }
}

function main(args) {
  if (args[0] === '--nigeria') {
    const run = readRun(args[1], require('./nigeria.json'))
    console.log(JSON.stringify({ ...run, ...nigeriaScore(run) }, null, 2))
    return
  }
  const after = args[0] === '--after'
  if (after) args.shift()
  const extract = args[0] === '--extract'
  if (extract) args.shift()
  if (extract && !args.length) throw Error('Pass one or more completed JSONL logs')
  const runs = args.length ? args.map(filename => readRun(filename)) : after ? require('./after.json') : require('./previews.json')
  if (extract) {
    console.log(JSON.stringify(runs, null, 2).replace(/\[\s+(\d+),\s+("[^"]+"),\s+(\d+),\s+("[^"]+")\s+\]/g, '[$1, $2, $3, $4]'))
  } else {
    const results = runs.map(run => ({ model: run.model, rows: score(run) }))
    console.table(results.map(({ model, rows }) => ({ model, ...summary(rows) })))
    if (after) {
      const before = require('./previews.json')
      console.log('Only calls caught in both runs of the same model')
      console.table(results.map(({ model, rows }) => {
        const previous = score(before.find(run => run.model === model))
        const { count, firstMedianMs, secondMedianMs } = paired(previous, rows)
        const target = r => r.ref === '1 Corinthians 12:3'
        return { model, count, beforeMs: firstMedianMs, afterMs: secondMedianMs,
          quicker: rows.filter((r, i) => r.delay != null && previous[i].delay != null && r.delay < previous[i].delay).length,
          caseBeforeMs: previous.find(target).delay, caseAfterMs: rows.find(target).delay }
      }))
    }
    const small = results.find(r => r.model === 'moonshine-small')
    const base = results.find(r => r.model === 'whisper-base.en')
    if (small && base) console.log('Matched calls, Small vs Base.en', paired(small.rows, base.rows))
    console.table(results[0].rows.map((row, i) => ({
      clip: row.clip, ref: row.ref + (row.through ? '-' + row.through : ''),
      ...Object.fromEntries(results.map(({ model, rows }) => {
        const { delay, timely } = rows[i]
        return [model, delay == null ? 'miss' : (delay / 1000).toFixed(1) + (timely ? 's' : 's late')]
      }))
    })))
  }
}
if (require.main === module) main(process.argv.slice(2))
module.exports = { readRun, score, summary, median, paired, nigeriaScore }
