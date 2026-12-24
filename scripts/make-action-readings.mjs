// Rebuild the design sandbox's offline rehearsal data with Node 22.13+.
// Run from the project root after refreshing bible.db. No IPC or speech service.
import { DatabaseSync } from 'node:sqlite'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { validateKjvRows } from './lib/usfm-bible.mjs'

const db = new DatabaseSync('bible.db', { readOnly: true })
const data = {}
try {
  const query = db.prepare('SELECT Book, Chapter, Versecount, verse FROM bible WHERE Version = ? ORDER BY Book, Chapter, Versecount')
  query.setReturnArrays(true)
  for (const version of ['KJV', 'WEB', 'BSB']) {
    const rows = query.all(version)
    if (version === 'KJV') validateKjvRows(rows)
    const books = []
    for (const [b, c, n, text] of rows) {
      books[b] ??= []
      books[b][c] ??= []
      if (books[b][c][n] || !text.trim()) throw Error('Invalid entry in ' + version)
      books[b][c][n] = text.trim()
    }
    if (books.length !== 66 || books.flat().filter(Boolean).length !== 1189) throw Error('Incomplete ' + version)
    data[version] = books
  }
} finally {
  db.close()
}
writeFileSync('src/design/screens/action/readings.json.gz', gzipSync(JSON.stringify(data), { level: 8 }))

