import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { bookIdMap } from './books'
import { createVerseLookup } from './verseLookup'

it('seeks by version and reference for both existence checks and disputed readings', () => {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(`CREATE TABLE bible (Version TEXT, Book INTEGER, Chapter INTEGER, Versecount INTEGER, verse TEXT);
      CREATE INDEX idx_bible_lookup ON bible (Version, Book, Chapter, Versecount)`)
    const insert = db.prepare('INSERT INTO bible VALUES (?,?,?,?,?)')
    insert.run('KJV', bookIdMap.Isaiah, 40, 29, 'He giveth power')
    insert.run('BSB', bookIdMap.Isaiah, 40, 29, 'He gives power')
    insert.run('BSB', bookIdMap.Isaiah, 40, 30, 'Even youths')
    const queries: string[] = []
    const lookup = createVerseLookup({
      prepare(sql) {
        queries.push(sql)
        return db.prepare(sql)
      },
    }, ['KJV', 'BSB'])
    expect(lookup.verseTexts('Isaiah', 40, 29).sort()).toEqual(['He gives power', 'He giveth power'])
    expect(lookup.verseExists('Isaiah', 40, 30)).toBe(true)
    expect(lookup.verseExists('Isaiah', 40, 32)).toBe(false)
    expect(lookup.verseTexts('1 John', 2, 29)).toEqual([])
    expect(lookup.verseExists('unknown', 40, 29)).toBe(false)
    for (const sql of queries) {
      const plan = db.prepare('EXPLAIN QUERY PLAN ' + sql).all('KJV', 'BSB', bookIdMap.Isaiah, 40, 29)
      expect(plan.some(row => String(row.detail).includes('SEARCH bible') && String(row.detail).includes('idx_bible_lookup'))).toBe(true)
    }
  } finally {
    db.close()
  }
})
