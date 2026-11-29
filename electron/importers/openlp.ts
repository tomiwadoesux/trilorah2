/**
 * OpenLP's song library (songs.sqlite), read directly.
 *
 * OpenLP keeps each song's words as OpenLyrics-style XML in one column, with
 * the sung order in `verse_order` ("v1 c1 v2 c1"). The generic table harvest
 * would hand those tags over as lyrics, so this reader exists. It also brings
 * what OpenLP keeps beside the words: authors, topics (tags), the hymnal and
 * number, the operator's comments, alternate titles, and the song's theme name.
 *
 * Checked against a real OpenLP 3 library on 2026-11-29 (175 songs). Older
 * libraries put the hymnal on the song row itself (`song_book_id`,
 * `song_number`); both layouts are read. The database is opened read-only.
 */
import { columnsOf, openDatabase, quote, tableNames } from './generic'
import type { ForeignPresentation, ForeignSlide } from './propresenter'
import { xmlText } from './text'

const MAX_SONGS = 10_000
const TYPE_LABELS: Record<string, string> = { v: 'Verse', c: 'Chorus', b: 'Bridge', p: 'Pre-Chorus', i: 'Intro', e: 'Ending', o: 'Other', t: 'Tag' }

const text = (value: unknown) => Buffer.isBuffer(value) ? value.toString('utf8') : typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value)

interface Verse { key: string; type: string; label: string; lang: string; lines: string[] }

/** The verses in OpenLP's lyrics XML, in document order, one language only. */
export function parseOpenLpLyrics(xml: string): { verses: Verse[]; translations: number } {
  const verses: Verse[] = []
  let translations = 0
  const seen = new Map<string, string>()
  for (const match of xml.matchAll(/<verse\b([^>]*)>([\s\S]*?)<\/verse>/gi)) {
    const attrs = Object.fromEntries([...match[1].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map(a => [a[1].toLowerCase(), a[2]]))
    const type = (attrs.type || attrs.name?.[0] || 'v').toLowerCase().slice(0, 1)
    const label = (attrs.label ?? attrs.name?.slice(1) ?? '').trim()
    const lang = (attrs.lang ?? '').toLowerCase()
    const key = `${type}${label.toLowerCase()}`
    const first = seen.get(key)
    if (first !== undefined && lang && first !== lang) { translations++; continue }
    if (first === undefined) seen.set(key, lang)
    const cdata = [...match[2].matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)].map(c => c[1])
    let body = cdata.length ? cdata.join('\n') : xmlText(match[2].replace(/<br\s*\/?>/gi, '\n').replace(/<\/lines>/gi, '\n').replace(/<[^>]+>/g, ''))
    // OpenLP's own markers: optional slide splits and {tag}…{/tag} formatting.
    body = body.replace(/\[---\]|\[--\}\{--\]/g, '\n').replace(/\{\/?[a-z][^}]*\}/gi, '')
    const lines = body.replace(/\r\n?/g, '\n').split('\n').map(line => line.trimEnd())
    while (lines.length && !lines[0].trim()) lines.shift()
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
    verses.push({ key, type, label, lang, lines })
  }
  return { verses, translations }
}

/** "v1 c1 v2 c1" → indexes into the verses; a bare "c" means the first chorus. */
export function parseVerseOrder(order: string, verses: Verse[]): number[] | undefined {
  const indexes: number[] = []
  for (const token of order.toLowerCase().split(/[\s,]+/).filter(Boolean)) {
    let index = verses.findIndex(verse => verse.key === token)
    if (index < 0 && /^[a-z]$/.test(token)) index = verses.findIndex(verse => verse.type === token)
    if (index >= 0) indexes.push(index)
  }
  if (!indexes.length) return undefined
  const identity = indexes.length === verses.length && indexes.every((index, i) => index === i)
  return identity ? undefined : indexes
}

export function parseOpenLpLibrary(file: string): ForeignPresentation[] {
  const db = openDatabase(file)
  try {
    const tables = new Set(tableNames(db))
    if (!tables.has('songs')) throw new Error('This OpenLP library has no songs table.')
    const songColumns = columnsOf(db, 'songs').map(column => column.name)
    const has = (column: string) => songColumns.includes(column)
    const wanted = ['id', 'title', 'lyrics', 'verse_order', 'alternate_title', 'copyright', 'comments', 'ccli_number', 'theme_name', 'song_book_id', 'song_number'].filter(has)
    const rows = db.prepare(`SELECT ${wanted.map(quote).join(', ')} FROM songs ORDER BY id LIMIT ${MAX_SONGS + 1}`).all() as Record<string, unknown>[]
    if (rows.length > MAX_SONGS) throw new Error('The OpenLP library contains too many songs for one import.')
    const joined = (table: string, link: string, columns: string[]) => tables.has(table) && tables.has(link) ? db.prepare(`SELECT ${columns.join(', ')} FROM ${quote(link)} AS l JOIN ${quote(table)} AS t ON t.id = l.${quote(table === 'authors' ? 'author_id' : table === 'topics' ? 'topic_id' : 'songbook_id')} WHERE l.song_id = ?`) : null
    const authors = joined('authors', 'authors_songs', ['t.display_name AS name', 't.first_name AS first', 't.last_name AS last'])
    const topics = joined('topics', 'songs_topics', ['t.name AS name'])
    const books = joined('song_books', 'songs_songbooks', ['t.name AS name', 'l.entry AS entry'])
    const legacyBook = tables.has('song_books') && has('song_book_id') ? db.prepare('SELECT name FROM song_books WHERE id = ?') : null
    const media = tables.has('media_files') ? db.prepare('SELECT file_path FROM media_files WHERE song_id = ? ORDER BY weight, id') : null
    return rows.map(row => {
      const title = text(row.title).trim() || 'Untitled song'
      const warnings: string[] = []
      try {
        const { verses, translations } = parseOpenLpLyrics(text(row.lyrics))
        if (translations) warnings.push(`${title}: ${translations} verse translation(s) in a second language were not imported.`)
        const slides: ForeignSlide[] = verses.map(verse => ({ label: `${TYPE_LABELS[verse.type] ?? 'Verse'}${verse.label ? ` ${verse.label}` : ''}`, text: verse.lines.join('\n'), media: [] }))
        const files = media ? (media.all(row.id) as Array<{ file_path: unknown }>).map(file => text(file.file_path)).filter(Boolean) : []
        if (files.length && slides.length) slides[0].media.push(...files)
        const names = authors ? (authors.all(row.id) as Array<{ name: unknown; first: unknown; last: unknown }>).map(a => text(a.name).trim() || [text(a.first), text(a.last)].join(' ').trim()).filter(Boolean) : []
        const tags = topics ? (topics.all(row.id) as Array<{ name: unknown }>).map(t => text(t.name).trim()).filter(Boolean) : []
        let songbook = '', number = ''
        const book = books ? (books.all(row.id) as Array<{ name: unknown; entry: unknown }>)[0] : undefined
        if (book) { songbook = text(book.name).trim(); number = text(book.entry).trim() }
        else if (legacyBook && row.song_book_id) {
          const legacy = legacyBook.get(row.song_book_id) as { name: unknown } | undefined
          songbook = text(legacy?.name).trim(); number = text(row.song_number).trim()
        }
        const alternate = text(row.alternate_title).trim()
        const look = text(row.theme_name).trim()
        return {
          title, slides, warnings,
          authors: [...new Set(names)],
          copyright: text(row.copyright).trim() || undefined,
          ccliNumber: text(row.ccli_number).trim() || undefined,
          notes: text(row.comments).trim() || undefined,
          ...(alternate ? { alternateTitles: [alternate] } : {}),
          ...(tags.length ? { tags } : {}),
          ...(songbook ? { songbook } : {}),
          ...(number ? { number } : {}),
          ...(look ? { look } : {}),
          arrangement: parseVerseOrder(text(row.verse_order), verses),
        }
      } catch (error) {
        return { title, slides: [], warnings: [`${title}: ${error instanceof Error ? error.message : 'The song could not be read.'}`] }
      }
    })
  } finally { db.close() }
}
