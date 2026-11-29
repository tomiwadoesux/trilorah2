import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseOpenLpLibrary, parseOpenLpLyrics, parseVerseOrder } from './openlp'
import { convertForeign } from './foreignImport'
import { detect } from './generic'

// better-sqlite3 is compiled for Electron's ABI; under plain Node these cases run only when the module loads.
const Database: typeof import('better-sqlite3') | undefined = (() => { try { const loaded = createRequire(import.meta.url)('better-sqlite3'); new loaded(':memory:').close(); return loaded } catch { return undefined } })()
const sqliteIt = Database ? it : it.skip

let directory: string
const converted: string[] = []
beforeEach(async () => { directory = await fs.mkdtemp(path.join(os.tmpdir(), 'openlp-test-')) })
afterEach(async () => { for (const dir of [directory, ...converted.splice(0)]) await fs.rm(dir, { force: true, recursive: true }) })

/* The shape OpenLP 3 writes: CDATA verses, verse_order, join tables for authors, topics and hymnals. */
const LYRICS = `<?xml version='1.0' encoding='UTF-8'?>
<song version="1.0"><lyrics><verse type="v" label="1"><![CDATA[Great is Thy faithfulness, O God my Father;
There is no shadow of turning with Thee;]]></verse><verse type="c" label="1"><![CDATA[Great is Thy faithfulness!
Morning by morning new mercies I see;]]></verse><verse type="v" label="2"><![CDATA[Summer and winter, and springtime and harvest,
Sun, moon and stars in their courses above]]></verse><verse type="c" label="1" lang="yo"><![CDATA[Ìwọ ṣe olóòótọ́]]></verse></lyrics></song>`

function library(file: string) {
  const db = new Database!(file)
  db.exec(`CREATE TABLE songs (id INTEGER PRIMARY KEY, title TEXT, alternate_title TEXT, lyrics TEXT, verse_order TEXT, copyright TEXT, comments TEXT, ccli_number TEXT, theme_name TEXT, search_title TEXT, search_lyrics TEXT, create_date TEXT, last_modified TEXT, temporary INTEGER);
    CREATE TABLE authors (id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, display_name TEXT);
    CREATE TABLE authors_songs (author_id INTEGER, song_id INTEGER, author_type TEXT);
    CREATE TABLE topics (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE songs_topics (song_id INTEGER, topic_id INTEGER);
    CREATE TABLE song_books (id INTEGER PRIMARY KEY, name TEXT, publisher TEXT);
    CREATE TABLE songs_songbooks (songbook_id INTEGER, song_id INTEGER, entry TEXT);
    CREATE TABLE media_files (id INTEGER PRIMARY KEY, song_id INTEGER, file_path TEXT, file_hash TEXT, type TEXT, weight INTEGER);`)
  db.prepare('INSERT INTO songs (id, title, alternate_title, lyrics, verse_order, copyright, comments, ccli_number, theme_name) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run('Great Is Thy Faithfulness', 'Morning by morning', LYRICS, 'v1 c1 v2 c1', '1923 Hope Publishing', 'Key of D, cut verse 3', '18723', 'Evening')
  db.prepare('INSERT INTO songs (id, title, lyrics, verse_order) VALUES (2, ?, ?, ?)').run('Plain', '<song><lyrics><verse type="v" label="1"><![CDATA[Only verse]]></verse></lyrics></song>', '')
  db.exec(`INSERT INTO authors VALUES (1, 'Thomas', 'Chisholm', 'Thomas O. Chisholm'), (2, 'William', 'Runyan', 'William M. Runyan');
    INSERT INTO authors_songs VALUES (1, 1, 'words'), (2, 1, 'music');
    INSERT INTO topics VALUES (1, 'Faithfulness'), (2, 'Morning');
    INSERT INTO songs_topics VALUES (1, 1), (1, 2);
    INSERT INTO song_books VALUES (1, 'Hymns of Faith', 'Hope');
    INSERT INTO songs_songbooks VALUES (1, 1, '42');`)
  db.close()
}

describe('OpenLP lyrics', () => {
  it('reads CDATA verses, labels them by type, keeps one language, and follows the verse order', () => {
    const { verses, translations } = parseOpenLpLyrics(LYRICS)
    expect(verses.map(verse => [verse.key, verse.lines[0]])).toEqual([['v1', 'Great is Thy faithfulness, O God my Father;'], ['c1', 'Great is Thy faithfulness!'], ['v2', 'Summer and winter, and springtime and harvest,']])
    expect(translations).toBe(1)
    expect(parseVerseOrder('v1 c1 v2 c1', verses)).toEqual([0, 1, 2, 1])
    expect(parseVerseOrder('c v1 v2', verses)).toEqual([1, 0, 2])
    // The written order needs no arrangement.
    expect(parseVerseOrder('v1 c1 v2', verses)).toBeUndefined()
    expect(parseVerseOrder('', verses)).toBeUndefined()
  })
  it('reads OpenLyrics lines and breaks when there is no CDATA', () => {
    const { verses } = parseOpenLpLyrics('<lyrics><verse name="c1"><lines>Sing it<br/>again &amp; again</lines></verse></lyrics>')
    expect(verses[0]).toMatchObject({ key: 'c1', type: 'c', lines: ['Sing it', 'again & again'] })
  })
})

describe('OpenLP library import', () => {
  sqliteIt('is told apart from a generic database and imports every field the library holds', async () => {
    const file = path.join(directory, 'songs.sqlite')
    library(file)
    expect((await detect({ name: 'songs.sqlite', file })).kind).toBe('openlp')
    const songs = parseOpenLpLibrary(file)
    expect(songs).toHaveLength(2)
    expect(songs[0]).toMatchObject({
      title: 'Great Is Thy Faithfulness', authors: ['Thomas O. Chisholm', 'William M. Runyan'], copyright: '1923 Hope Publishing', ccliNumber: '18723',
      notes: 'Key of D, cut verse 3', alternateTitles: ['Morning by morning'], tags: ['Faithfulness', 'Morning'], songbook: 'Hymns of Faith', number: '42', look: 'Evening', arrangement: [0, 1, 2, 1],
    })
    expect(songs[0].slides.map(slide => slide.label)).toEqual(['Verse 1', 'Chorus 1', 'Verse 2'])
    expect(songs[0].warnings[0]).toMatch(/translation/)
    expect(songs[1]).toMatchObject({ title: 'Plain', authors: [], arrangement: undefined })

    const result = await convertForeign([file]); converted.push(result.directory)
    const data = result.manifest.categories.songs!.map(item => item.data)
    expect(data[0]).toMatchObject({ title: 'Great Is Thy Faithfulness', arrangement: [0, 1, 2, 1], tags: ['Faithfulness', 'Morning'], songbook: 'Hymns of Faith', number: '42', notes: 'Key of D, cut verse 3' })
    expect(data[0].sections.map((section: { label: string }) => section.label)).toEqual(['Verse 1', 'Chorus 1', 'Verse 2'])
    expect(JSON.stringify(data)).not.toContain('<')
    // The run plays the arrangement: the chorus comes up twice from one section.
    const rows = result.manifest.categories.service![0].data.segments.flatMap((segment: { items: Array<{ source: string; section?: string }> }) => segment.items).filter((row: { source: string }) => row.source === 'song')
    expect(rows.slice(0, 4).map((row: { section?: string }) => row.section)).toEqual(['Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 1'])
    expect(result.warnings.some(warning => /name their own theme/.test(warning))).toBe(true)
    expect(result.questions).toEqual([])
  })
})
