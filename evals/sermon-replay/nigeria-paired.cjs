// Put the prepared continuous.wav, new-a.wav and heldout.wav in WORK.
// python3 evals/sermon-replay/prepare.py WORK WORK/paired.wav --paired
// Replay that file once per build with evals/sermon-replay.cjs, then run
// node evals/sermon-replay/nigeria-paired.cjs BEFORE.jsonl [AFTER.jsonl].
// Only timing and reference metadata leave the replay logs.
// "Incorrect" measures previews outside the labelled requests. A relevant
// quotation during commentary can be an extra suggestion by this definition.
const assert = require('node:assert/strict')
const { readRun, median } = require('./score.cjs')
const recording = require('./nigeria-paired.json')
const sources = { continuous: require('./nigeria.json'), ...require('./nigeria-extra.json') }
const ms = seconds => Math.round(seconds * 1000)
const margin = 350
const limit = 8000

// Use the labels on the original recordings, including the correction of
// Psalm 36 to Psalm 34. No timestamps or reference hints go into either model.
const calls = []
const controls = []
for (const clip of recording.clips) {
  const source = sources[clip.source]
  const time = seconds => ms(clip.offset + seconds - clip.start)
  for (const { at, endAt, speaker, kind, ref, endVerse } of source.calls) {
    if (at < clip.start || at >= clip.end) continue
    const last = endVerse ? endAt ?? recording.rangeEndSecondsInSource[ref] : at
    assert.ok(last >= at && last < clip.end, 'Missing spoken end time for ' + ref)
    calls.push({ speaker, kind, ref, endVerse, firstMs: time(at), lastMs: time(last) })
  }
  const windows = clip.control ? [clip] : source.controls ?? []
  for (const { start, end, control } of windows) {
    if (start >= clip.end || end <= clip.start) continue
    // Include the following silence when a control runs to the end of a cut.
    const stop = end < clip.end ? end : clip.end + recording.gapSeconds
    controls.push({ control, startMs: time(Math.max(start, clip.start)), endMs: time(stop) })
  }
}
assert.equal(calls.length, 19)
assert.equal(new Set(calls.map(c => c.ref)).size, calls.length)
assert.equal(controls.length, 4)

function stats(rows, field) {
  const hits = rows.map(row => row[field]).filter(delay => delay !== null)
  return { targets: rows.length, under2s: hits.filter(delay => delay < 2000).length,
    within8s: hits.length, medianMs: median(hits) }
}

function scorePaired(run) {
  const results = calls.map(call => ({ ...call, firstDelayMs: null, completeDelayMs: null }))
  const seen = new Set()
  const spoiled = new Set()
  const incorrect = new Set(['premature', 'wrong-range', 'other-reference', 'control'])
  const events = run.previews.map(([time, ref, end, source]) => {
    const start = Number(ref.split(':').at(-1))
    const endVerse = end === start ? null : end
    const control = controls.find(c => time >= c.startMs && time < c.endMs)
    // A later spoken number closes the previous window even when both calls
    // occur in the same clip. A duplicate cannot cover another missed call.
    const active = results.findLast(c => time >= c.firstMs - margin)
    const target = results.find(c => c.ref === ref)
    const full = !!endVerse && endVerse === target?.endVerse
    const key = ref + '-' + (endVerse ?? '')
    let status
    if (target && (time < target.firstMs - margin || (full && time < target.lastMs - margin))) {
      status = 'premature'
    } else if (target && endVerse && !full) {
      status = 'wrong-range'
    } else if (!target || target !== active) {
      status = 'other-reference'
    } else if (target.endVerse && !full && target.completeDelayMs !== null) {
      status = 'reopened-start'
    } else if (seen.has(key)) {
      status = 'duplicate'
    } else if (control) {
      status = 'control'
    } else if (time > (full ? target.lastMs : target.firstMs) + limit) {
      status = 'late'
    } else {
      // Accept the opening verse alone while a range is being spoken. A
      // complete hit requires the exact end and gets its own eight seconds.
      seen.add(key)
      status = full ? 'range' : 'start'
      if (time <= target.firstMs + limit) target.firstDelayMs ??= Math.max(0, time - target.firstMs)
      if (full || !target.endVerse) target.completeDelayMs ??= Math.max(0, time - target.lastMs)
    }
    // Also count successful calls with no conflicting preview during
    // their scoring window. Reissuing the same verse in another version
    // is tracked as a duplicate, never a different destination.
    if (active && time <= active.lastMs + limit && (incorrect.has(status) || status === 'reopened-start')) {
      spoiled.add(active.ref)
    }
    return { time, ref, endVerse, source, status, ...(control && { control: control.control }) }
  })
  const counts = {}
  for (const { status } of events) counts[status] = (counts[status] ?? 0) + 1
  const windows = controls.map(control => ({
    ...control, previewCount: events.filter(event => event.control === control.control).length
  }))
  const { model, frameMs, frames, backlog, numberListener, p99LagMs, maxLagMs } = run
  return {
    model, frameMs, frames, backlog, p99LagMs, maxLagMs,
    ...(run.bookListener && { bookListener: run.bookListener }),
    numberListenerReady: !!numberListener?.ready, numberListenerErrors: numberListener?.errors,
    first: stats(results, 'firstDelayMs'),
    complete: stats(results, 'completeDelayMs'),
    ranges: stats(results.filter(row => row.endVerse), 'completeDelayMs'),
    followUps: stats(results.filter(row => row.kind === 'context'), 'completeDelayMs'),
    cleanUnder2s: results.filter(r => r.completeDelayMs !== null && r.completeDelayMs < 2000 && !spoiled.has(r.ref)).length,
    incorrectPreviews: events.filter(e => incorrect.has(e.status)).length,
    duplicates: counts.duplicate ?? 0,
    counts, controls: windows, results, events
  }
}

function compare(before, after, field) {
  const changes = before.results.map((row, i) => ({
    ref: row.ref, beforeMs: row[field], afterMs: after.results[i][field]
  }))
  const both = changes.filter(c => c.beforeMs !== null && c.afterMs !== null)
  return {
    commonHits: both.length,
    beforeMedianMs: median(both.map(c => c.beforeMs)),
    afterMedianMs: median(both.map(c => c.afterMs)),
    faster: both.filter(c => c.beforeMs > c.afterMs).length,
    slower: both.filter(c => c.beforeMs < c.afterMs).length,
    lost: changes.filter(c => c.beforeMs !== null && c.afterMs === null).map(c => c.ref),
    gained: changes.filter(c => c.beforeMs === null && c.afterMs !== null).map(c => c.ref),
    changes
  }
}

if (require.main === module) {
  const args = process.argv.slice(2)
  assert.ok(args.length === 1 || args.length === 2, 'Pass BEFORE.jsonl [AFTER.jsonl]')
  // readRun checks identity, frame accounting and consumption of every byte.
  const [before, after] = args.map(file => scorePaired(readRun(file, recording)))
  console.log(JSON.stringify({
    wavSha256: recording.replayWavSha256, toleranceMs: margin, before, after,
    ...(after && { comparison: { first: compare(before, after, 'firstDelayMs'),
      complete: compare(before, after, 'completeDelayMs') } })
  }, null, 2))
}
module.exports = { calls, controls, scorePaired, compare }
