// node evals/sermon-replay/nigeria-extra.cjs NEW-A.jsonl HELDOUT.jsonl
// Timings use elapsed time to desktop dispatch. Only references and timing
// metadata leave the private logs. Never send the labels into speech input.
const assert = require('node:assert/strict')
const { readRun, median } = require('./score.cjs')
const labels = require('./nigeria-extra.json')

const ms = seconds => Math.round(seconds * 1000)
const margin = 350

function scoreExtra(run, recording) {
  const calls = recording.calls
  const controls = recording.controls.map(control => ({ ...control, previews: [] }))
  const previews = run.previews.map(([time, ref, end, source]) => {
    const verse = Number(ref.split(':').at(-1))
    const endVerse = end === verse ? null : end
    const clip = recording.clips.findLast(c => ms(c.offset) <= time)
    const control = controls.find(c => time >= ms(c.start) && time < ms(c.end))
    const inClip = calls.filter(c => c.at >= clip.offset && c.at < clip.offset + clip.end - clip.start)
    // The two Psalm calls share one clip. Open the correction's window
    // 350 ms before its label and give it exclusive ownership from then on.
    const call = inClip.findLast(c => time >= ms(c.at) - margin) ?? inClip[0]
    const delayMs = call ? time - ms(call.at) : null
    let status
    if (control) status = 'control'
    else if (!call || ref !== call.ref) status = 'other-reference'
    else if (endVerse !== null && endVerse !== call.endVerse) status = 'wrong-range'
    else if (delayMs < -margin || (endVerse && time < ms(call.endAt) - margin)) status = 'premature'
    else if (delayMs > 8000) status = 'late'
    else status = endVerse ? 'full-range' : 'start'
    if (control) control.previews.push({ time, ref, endVerse, source, sinceStartMs: time - ms(control.start) })
    return { time, ref, endVerse, source, clip: clip.id, target: call?.ref ?? null, delayMs, status }
  })
  const results = calls.map(({ speaker, kind, ref, at, endVerse, endAt }) => {
    // A wrong endpoint cannot earn a hit for the starting verse. Count
    // a standalone start while waiting for the rest of a spoken range.
    const hits = previews.filter(p => p.target === ref && (p.status === 'start' || p.status === 'full-range'))
    const first = hits[0]
    const full = hits.find(p => p.status === 'full-range')
    return {
      speaker, kind, ref, at, endVerse, source: first?.source ?? null,
      delayMs: first ? Math.max(0, first.delayMs) : null,
      under2s: !!first && first.delayMs < 2000,
      completeRange: endVerse ? !!full : null,
      rangeDelayMs: full ? Math.max(0, full.time - ms(endAt)) : null,
      rangeFromStartMs: full ? Math.max(0, full.delayMs) : null
    }
  })
  return { ...run, results, previews, controls }
}

function summarize(rows) {
  const hits = rows.filter(row => row.delayMs !== null)
  return {
    targets: rows.length, under2s: hits.filter(row => row.under2s).length, within8s: hits.length,
    medianMs: median(hits.map(row => row.delayMs)),
    fullRanges: rows.filter(row => row.completeRange).length, totalRanges: rows.filter(row => row.endVerse).length
  }
}

function main(args) {
  assert.equal(args.length, 2, 'Pass NEW-A.jsonl and HELDOUT.jsonl, in that order')
  const runs = ['new-a', 'heldout'].map((name, i) => {
    const recording = labels[name]
    // readRun validates the WAV hash, duration, model, full frames including
    // the silent tail, and equality of sent and acknowledged audio bytes.
    const run = readRun(args[i], recording)
    assert.equal(run.frameMs, 256, 'Use the desktop microphone cadence')
    return { name, ...scoreExtra(run, recording) }
  })
  const all = runs.flatMap(run => run.results)
  const controls = runs.flatMap(run => run.controls)
  const previews = runs.flatMap(run => run.previews)
  console.log(JSON.stringify({
    total: summarize(all),
    named: summarize(all.filter(row => row.kind === 'named')),
    correction: summarize(all.filter(row => row.kind === 'correction')),
    controlWindows: controls.length,
    controlWindowsWithPreviews: controls.filter(row => row.previews.length).length,
    previewsByStatus: previews.reduce((counts, p) => {
      counts[p.status] = (counts[p.status] ?? 0) + 1
      return counts
    }, {}),
    runs
  }, null, 2))
}
if (require.main === module) main(process.argv.slice(2))
module.exports = { scoreExtra, summarize }
