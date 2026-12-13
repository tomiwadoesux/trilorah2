/**
 * Where the other presentation apps keep their libraries on this computer.
 *
 * A church moving to Trilorah rarely knows that EasyWorship's songs live in
 * a public Documents folder or that OpenLP's are an SQLite file under
 * AppData. The finder looks in the places each app uses, says what it found
 * in plain words ("EasyWorship — 223 songs, 48 pictures and videos"), and
 * hands the importer the same file list a person would have picked by hand.
 * Nothing is read beyond a song count and file names; nothing is changed.
 *
 * The locations were checked on a PC with the apps installed (2026-11-29):
 *   EasyWorship 7   C:\Users\Public\Documents\Softouch\EasyWorship\<profile>\v6.1\Databases\Data
 *                   with the media beside it in <profile>\Resources\{Images,Videos}
 *   OpenLP 3        %AppData%\openlp\data\songs\songs.sqlite
 *   ProPresenter 7  %AppData%\RenewedVision\ProPresenter\Workspaces\<id>\Media, documents
 *                   wherever the church keeps them (Documents\ProPresenter by default)
 *   MediaShout 7    %AppData%\MediaShout\MediaShout 7 holds templates (no songs); scripts
 *                   are wherever the church saved them, Documents by default
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { MEDIA_TYPES } from '../media/mediaImport'
import type { FoundApp, FoundLibrary } from '../../shared/foreignImport'

export type { FoundApp, FoundLibrary }

export interface FinderRoots {
  easyworship: string[]
  openlp: string[]
  propresenter: string[]
  mediashout: string[]
  videopsalm: string[]
  songbeamer: string[]
  opensong: string[]
}

const MEDIA_EXTENSIONS = new Set<string>([...MEDIA_TYPES.photo, ...MEDIA_TYPES.video])
const MAX_FILES = 5000
const MAX_MEDIA = 5000

/** The folders each app uses, for this user on this platform. */
export function knownRoots(env: NodeJS.ProcessEnv = process.env, home: string = os.homedir(), platform: NodeJS.Platform = process.platform): FinderRoots {
  const documents = path.join(home, 'Documents')
  const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming')
  const programData = env.ProgramData || 'C:\\ProgramData'
  const publicDocuments = path.join(env.PUBLIC || 'C:\\Users\\Public', 'Documents')
  const macSupport = path.join(home, 'Library', 'Application Support')
  const win = platform === 'win32', mac = platform === 'darwin'
  return {
    easyworship: win ? [path.join(publicDocuments, 'Softouch', 'EasyWorship'), path.join(documents, 'Softouch', 'EasyWorship')] : [],
    openlp: win ? [path.join(appData, 'openlp', 'data', 'songs')] : mac ? [path.join(macSupport, 'openlp', 'data', 'songs')] : [path.join(home, '.local', 'share', 'openlp', 'songs')],
    propresenter: [path.join(documents, 'ProPresenter'), ...(win ? [path.join(programData, 'RenewedVision', 'ProPresenter'), path.join(appData, 'RenewedVision', 'ProPresenter')] : mac ? [path.join(macSupport, 'RenewedVision', 'ProPresenter')] : [])],
    mediashout: win ? [path.join(documents, 'MediaShout 7'), path.join(documents, 'MediaShout'), path.join(appData, 'MediaShout')] : [],
    videopsalm: [path.join(documents, 'VideoPsalm')],
    songbeamer: [path.join(documents, 'SongBeamer')],
    opensong: [path.join(documents, 'OpenSong', 'Songs')],
  }
}

const exists = (file: string) => { try { return fs.statSync(file).isFile() } catch { return false } }
const directory = (dir: string) => { try { return fs.statSync(dir).isDirectory() } catch { return false } }
const list = (dir: string) => { try { return fs.readdirSync(dir, { withFileTypes: true }) } catch { return [] as fs.Dirent[] } }

/** Files under `dir` (depth-limited) whose extension is in `wanted`; never follows links. */
function walk(dir: string, wanted: Set<string>, depth: number, out: string[], max: number): void {
  if (out.length >= max || depth < 0) return
  for (const entry of list(dir)) {
    if (out.length >= max) return
    const full = path.join(dir, entry.name)
    if (entry.isSymbolicLink()) continue
    if (entry.isDirectory()) walk(full, wanted, depth - 1, out, max)
    else if (entry.isFile() && wanted.has(path.extname(entry.name).toLowerCase())) out.push(full)
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const mediaWords = (n: number) => (n ? `, ${n} ${n === 1 ? 'picture or video' : 'pictures and videos'}` : '')

/** "Songs.db" row count without the importer: a cheap, read-only look. */
function countRows(file: string, table: string, countSongs?: (file: string, table: string) => number | undefined): number | undefined {
  try { return countSongs?.(file, table) } catch { return undefined }
}

/**
 * Everything found, one entry per library. `countSongs` is injected so the
 * SQLite binary stays with the importer (and out of tests that lack it).
 */
export function scanLibraries(roots: FinderRoots, countSongs?: (file: string, table: string) => number | undefined): FoundLibrary[] {
  const found: FoundLibrary[] = []
  // EasyWorship: a profile folder holds the databases and the Resources beside them.
  for (const root of roots.easyworship) {
    for (const profile of list(root).filter(entry => entry.isDirectory())) {
      const location = path.join(root, profile.name)
      const legacy = path.join(location, 'Databases', 'Data')
      const files = list(legacy).filter(entry => entry.isFile())
      const table = files.find(entry => entry.name.toLowerCase() === 'songs.db')
      const memo = files.find(entry => entry.name.toLowerCase() === 'songs.mb')
      if (table && memo) {
        found.push({ id: 'easyworship-legacy:' + location, app: 'easyworship', name: 'EasyWorship 2007 / 2009',
          location: legacy, summary: 'a song library', files: [path.join(legacy, table.name), path.join(legacy, memo.name)], media: [] })
      }
      const data = path.join(root, profile.name, 'v6.1', 'Databases', 'Data')
      const songs = path.join(data, 'Songs.db'), words = path.join(data, 'SongWords.db')
      if (!exists(songs) || !exists(words)) continue
      const media: string[] = []
      for (const kind of ['Images', 'Videos']) walk(path.join(root, profile.name, 'Resources', kind), MEDIA_EXTENSIONS, 1, media, MAX_MEDIA)
      const count = countRows(songs, 'song', countSongs)
      found.push({ id: `easyworship:${path.join(root, profile.name)}`, app: 'easyworship', name: 'EasyWorship', location: path.join(root, profile.name),
        summary: `${count === undefined ? 'a song library' : plural(count, 'song')}${mediaWords(media.length)}`, files: [songs, words], media })
    }
  }
  for (const root of roots.openlp) {
    const file = path.join(root, 'songs.sqlite')
    if (!exists(file)) continue
    const count = countRows(file, 'songs', countSongs)
    found.push({ id: `openlp:${file}`, app: 'openlp', name: 'OpenLP', location: root, summary: count === undefined ? 'a song library' : plural(count, 'song'), files: [file], media: [] })
  }
  {
    const files: string[] = [], media: string[] = []
    const seen = new Set<string>()
    for (const root of roots.propresenter) {
      if (!directory(root)) continue
      walk(root, new Set(['.pro', '.pro6', '.pro6x', '.proplaylist', '.probundle']), 6, files, MAX_FILES)
      walk(root, MEDIA_EXTENSIONS, 6, media, MAX_MEDIA)
      seen.add(root)
    }
    if (files.length) found.push({ id: 'propresenter', app: 'propresenter', name: 'ProPresenter', location: [...seen].join(' · '), summary: `${plural(files.length, 'presentation')}${mediaWords(media.length)}`, files, media })
  }
  {
    const files: string[] = [], media: string[] = []
    const seen = new Set<string>()
    for (const root of roots.mediashout) {
      if (!directory(root)) continue
      walk(root, new Set(['.ssc', '.sc7', '.ssc7', '.db', '.sqlite']), 4, files, MAX_FILES)
      walk(root, MEDIA_EXTENSIONS, 4, media, MAX_MEDIA)
      seen.add(root)
    }
    if (files.length) found.push({ id: 'mediashout', app: 'mediashout', name: 'MediaShout', location: [...seen].join(' · '), summary: `${plural(files.length, 'script or database')}${mediaWords(media.length)}`, files, media })
  }
  const simple: Array<[FoundApp, string, string[], Set<string>, string]> = [
    ['videopsalm', 'VideoPsalm', roots.videopsalm, new Set(['.json']), 'songbook'],
    ['songbeamer', 'SongBeamer', roots.songbeamer, new Set(['.sng']), 'song'],
    ['opensong', 'OpenSong', roots.opensong, new Set(['']), 'song'],
  ]
  for (const [app, name, appRoots, extensions, unit] of simple) {
    const files: string[] = []
    const seen = new Set<string>()
    for (const root of appRoots) {
      if (!directory(root)) continue
      walk(root, extensions, 4, files, MAX_FILES)
      seen.add(root)
    }
    if (files.length) found.push({ id: app, app, name, location: [...seen].join(' · '), summary: plural(files.length, unit), files, media: [] })
  }
  return found
}
