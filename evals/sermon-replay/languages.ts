// Text-only checks. These exercise distinct stages after audio transcription.
// Run from the project root with Node 22.13+ using node --import tsx.
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { bookIdMap } from '../../electron/data/books'
import { searchBible, type SearchableDb } from '../../electron/data/bibleSearch'
import { getLanguagePack } from '../../electron/engine/lang'
import { SpokenReferenceResolver, type ResolvedReference } from '../../electron/engine/referenceResolver'
import { QuoteMatcher } from '../../electron/engine/quoteMatcher'
import { BIBLE_VERSIONS } from '../../shared/bibleVersions'
import { serviceLanguages } from '../../shared/serviceLanguage'
import { HEARD_BAR, matchSongs, readsAsVerse, sharedWords } from '../../shared/songMatch'
import { offlineSelection } from '../../shared/speechModels'

const examples = [
  ['en', 'English', 'John chapter three verse sixteen', 'the people gather in the valley to sing together'],
  ['es', 'Spanish', 'Juan capítulo tres versículo dieciséis', 'los pueblos cantan con esperanza en el valle verde'],
  ['fr', 'French', 'Jean chapitre trois verset seize', 'tous les peuples chantent ensemble dans la vallée verte'],
  ['pt', 'Portuguese', 'João capítulo três versículo dezesseis', 'todos os povos cantam juntos no vale verde'],
  ['hi', 'Hindi', 'यूहन्ना अध्याय तीन आयत सोलह', 'लोग हरी घाटी में एक साथ गाते हैं'],
  ['zh', 'Chinese', '约翰福音三章十六节', '大家在绿色的山谷里一起唱歌']
]

const db = new DatabaseSync('bible.db', { readOnly: true })
const lookup = db.prepare('SELECT Version FROM bible WHERE Book=? AND Chapter=? AND Versecount=? AND length(verse)>0 ORDER BY Version')
const bible = db.prepare('SELECT Book AS bookId, Chapter AS chapter, Versecount AS verse, verse AS text FROM bible WHERE Version=?')
const wording = db.prepare('SELECT verse FROM bible WHERE Book=? AND Chapter=? AND Versecount=? AND Version=?')
const quotes = new QuoteMatcher()
assert.ok(quotes.loadIndex(db))

function resolve(code: string, phrase: string) {
  const found: ResolvedReference[] = []
  const resolver = new SpokenReferenceResolver(ref => found.push(ref), { pack: getLanguagePack(code) })
  resolver.process(phrase, true)
  const ref = found.findLast(r => r.chapter && r.verse)
  if (!ref?.verse || !ref.chapter) return { destination: 'miss', versions: [] }
  const versions = lookup.all(bookIdMap[ref.book], ref.chapter, ref.verse).map(r => String(r.Version))
  return { destination: ref.book + ' ' + ref.chapter + ':' + ref.verse, versions }
}

const results = examples.map(([code, language, phrase, line]) => {
  const { destination, versions } = resolve(code, phrase)
  const songs = [{ id: 'local', title: 'Example', sections: [{ label: 'Verse', lines: [line] }] }]
  const version = serviceLanguages.find(l => l.code === code)?.bible
  quotes.setServiceBible(code === 'en' ? null : version ?? null, () =>
    bible.iterate(version!) as Iterable<{ bookId: number; chapter: number; verse: number; text: string }>)
  let quote = 'no local Bible'
  if (version) {
    const verse = wording.get(bookIdMap.John, 3, 16, version)?.verse
    assert.equal(typeof verse, 'string')
    quotes.updateTranscript(code === 'zh' ? String(verse).replace(/\s/g, '') : String(verse), true)
    quote = quotes.findQuotedVerse()?.ref ?? 'miss'
  }
  return {
    language, destination, quote,
    offline: offlineSelection({ asrProvider: 'offline', asrLanguage: code }),
    localBibles: versions.filter(v => BIBLE_VERSIONS[v]?.language === language).join(', ') || 'none',
    exactLineMatched: matchSongs(line, songs, HEARD_BAR, code).length === 1
  }
})
console.table(results)
const spanish = resolve('es', 'Lucas capítulo dos, versículo ocho')
console.log('Spanish control', spanish.destination, 'Reina-Valera available', spanish.versions.includes('RVR'))
const cuv = String(wording.get(bookIdMap.John, 3, 16, 'CUV')!.verse)
const line = cuv.replace(/[^\p{Script=Han}]/gu, '').slice(0, 14)
const terms = sharedWords(line, cuv, 'zh').slice(0, 6).join(' ')
const matches = searchBible(db as unknown as SearchableDb, terms, { version: 'CUV', limit: 8 })
assert.ok(readsAsVerse(line, matches.map(hit => hit.text), 'zh'), 'CUV check before offering a song')
db.close()
assert.ok(results.every(row => row.destination === 'John 3:16' && row.exactLineMatched &&
  (row.language === 'Hindi' ? row.quote === 'no local Bible' : row.quote === 'John 3:16')))
assert.ok(spanish.destination === 'Luke 2:8' && spanish.versions.includes('RVR'))
