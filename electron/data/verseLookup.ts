import type { SearchableDb } from './bibleSearch'
import { resolveBookId } from './books'

/** The bundled index starts with Version. Bind every installed code so a
 * disputed number needs only point lookups, even across translations. */
export function createVerseLookup(db: SearchableDb, versions: readonly string[]) {
  const where = `Version IN (${versions.map(() => '?').join(',')}) AND Book = ? AND Chapter = ? AND Versecount = ?`
  const check = db.prepare(`SELECT 1 FROM bible WHERE ${where} LIMIT 1`)
  const readings = db.prepare(`SELECT verse AS text FROM bible WHERE ${where}`)
  return {
    verseExists(book: string, chapter: number, verse: number) {
      const id = resolveBookId(book)
      return id !== undefined && !!check.get(...versions, id, chapter, verse)
    },
    verseTexts(book: string, chapter: number, verse: number) {
      const id = resolveBookId(book)
      if (id === undefined) return []
      const rows = readings.all(...versions, id, chapter, verse) as { text: string }[]
      return rows.map(row => row.text).filter(Boolean)
    },
  }
}
