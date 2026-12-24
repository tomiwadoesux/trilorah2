import fs from 'node:fs'
import { corpus, countReferences, mine } from './mine'

const rows = corpus()
const samplePhrases = ['jesus answered and said', 'jesus answered and said unto him', 'except a man be born again', 'and the lord spake unto moses saying', 'for god so loved']
const examples = Object.fromEntries(samplePhrases.map(phrase => [phrase, countReferences(rows, phrase)]))
const { distinct, shared, seeds } = mine(rows)
console.log(JSON.stringify({
  wordings: rows.length, references: new Set(rows.map(v => v.ref)).size, books: new Set(rows.map(v => v.ref.split(/ \d+:/)[0])).size,
  distinctSixWordPhrases: distinct, sharedAcrossReferences: shared, reviewPairs: seeds.length, examples,
}, null, 2))
const dest = process.argv.indexOf('--save')
if (dest > -1) {
  const file = fs.openSync(process.argv[dest + 1], 'wx')
  try {
    for (const seed of seeds) fs.writeSync(file, JSON.stringify(seed) + '\n')
  } finally { fs.closeSync(file) }
}
