/** Strip future words and source labels from independent teacher inputs. */
import fs from 'node:fs'
import path from 'node:path'
import { randomInt, randomUUID } from 'node:crypto'
import type { mine } from './mine'

type Seed = ReturnType<typeof mine>['seeds'][number]
const [, , input, out] = process.argv
if (!input || !out) throw Error('Supply seeds.jsonl and a new output directory')
const seeds: Seed[] = fs.readFileSync(input, 'utf8').trim().split('\n').map(line => JSON.parse(line))
const inputs = []
const key = []
for (const seed of seeds) {
  if (seed.source.ref === seed.rival.ref) throw Error('Candidates must be distinct')
  const full = seed.opening + ' ' + seed.continuation
  const contains = (text: string, phrase: string) => (' ' + text + ' ').includes(' ' + phrase + ' ')
  if (!contains(seed.source.normalized, full) || !contains(seed.rival.normalized, seed.opening) ||
    contains(seed.rival.normalized, full)) throw Error('Check source wording for ' + seed.source.ref)
  for (const latest of [seed.opening, full]) {
    const id = randomUUID()
    const pair = randomInt(2) ? [seed.source, seed.rival] : [seed.rival, seed.source]
    const candidates = pair.map(({ ref, version, normalized }, i) => ({
      id: i ? 'B' : 'A', reference: ref, edition: version, text: normalized
    }))
    // Both can be partial. Finality must not reveal the answer.
    inputs.push({ id, earlier: '', latest, isFinal: false, live: null, candidates })
    key.push({ id, sharedOpening: seed.opening, referencesAtOpening: seed.referencesAtOpening,
      exactCandidateId: latest === full ? candidates[pair.indexOf(seed.source)].id : null })
  }
}
for (let i = inputs.length - 1; i > 0; i--) {
  const j = randomInt(i + 1)
  ;[inputs[i], inputs[j]] = [inputs[j], inputs[i]]
}
fs.mkdirSync(out)
for (const [name, rows] of [['inputs', inputs], ['answer-key', key]] as const) {
  const file = fs.openSync(path.join(out, name + '.jsonl'), 'wx')
  try {
    for (const row of rows) fs.writeSync(file, JSON.stringify(row) + '\n')
  } finally { fs.closeSync(file) }
}
console.log(inputs.length + ' independent review inputs. Keep the key private from the reviewer.')
