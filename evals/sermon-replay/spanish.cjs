// Verify the separate 110-second Spanish recording and compare previews
// against the local Bible. Do not copy text from the log to the report.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { DatabaseSync } = require('node:sqlite')
const log = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(line => JSON.parse(line))
const start = log.find(e => e.kind === 'start')?.item
const done = log.find(e => e.kind === 'done')?.item
assert.equal(start?.wavSha256, 'aee60c0c26df1d4ccefb8fb6ef0b2f19a735fd15fcc76430fa2ca3d8db3b138a')
assert.equal(start.model, 'whisper-base')
assert.deepEqual(start.language, { asrLanguage: 'es-MX', engineLanguage: 'es', displayVersion: 'RVR' })
assert.equal(start.seconds, 110)
assert.equal(done?.frames, Math.ceil(116000 / start.frameMs))
const db = new DatabaseSync('bible.db', { readOnly: true })
const expected = db.prepare("SELECT verse FROM bible WHERE Book=41 AND Chapter=2 AND Versecount=8 AND Version='RVR'").get().verse
db.close()
const calls = [18900, 89600]
const previews = log.filter(({ kind, item }) => kind === 'on-verse-preview' && !item.operatorPush)
const matches = previews.filter(({ item }) => item.book === 'Luke' && item.chapter === 2 && item.verse === 8)
console.table(calls.map(at => {
  const preview = matches.find(({ ms }) => ms >= at - 350 && ms <= at + 8000)
  if (preview) assert.equal(preview.item.text, expected, 'Preview must contain local RVR wording')
  return { at, previewMs: preview?.ms ?? null, delayMs: preview ? Math.max(0, preview.ms - at) : null,
    matchesRVR: preview ? true : null }
}))
// Show all suggestions too. A correct hit alone would conceal a competing
// passage during the reading that follows the named call.
console.table(previews.map(({ ms, item }) => ({
  ms, ref: item.book + ' ' + item.chapter + ':' + item.verse, source: item.source ?? 'reference'
})))
