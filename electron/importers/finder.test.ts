import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { knownRoots, scanLibraries, type FinderRoots } from './finder'

let dir: string
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'finder-test-')) })
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }) })
const touch = (relative: string) => { const file = path.join(dir, relative); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, 'x'); return file }
const empty = (): FinderRoots => ({ easyworship: [], openlp: [], propresenter: [], mediashout: [], videopsalm: [], songbeamer: [], opensong: [] })

describe('the library finder', () => {
  it('finds the older EasyWorship pair in the profile without collecting the index or mixing versions', () => {
    const table = touch('ew/Default/Databases/Data/Songs.DB')
    const memo = touch('ew/Default/Databases/Data/SONGS.mb')
    touch('ew/Default/Databases/Data/SongKeys.DB')
    touch('ew/Other/Databases/Data/Songs.DB')
    const newer = touch('ew/Default/v6.1/Databases/Data/Songs.db')
    const lyrics = touch('ew/Default/v6.1/Databases/Data/SongWords.db')
    const found = scanLibraries({ ...empty(), easyworship: [path.join(dir, 'ew')] })
    expect(found.map(item => item.files)).toEqual([[table, memo], [newer, lyrics]])
    expect(found[0].id).not.toBe(found[1].id)
  })

  it('knows where each app keeps its library on Windows and on a Mac', () => {
    const win = knownRoots({ APPDATA: 'C:\\Users\\Ann\\AppData\\Roaming', ProgramData: 'C:\\ProgramData', PUBLIC: 'C:\\Users\\Public' }, 'C:\\Users\\Ann', 'win32')
    expect(win.easyworship[0]).toBe(path.join('C:\\Users\\Public', 'Documents', 'Softouch', 'EasyWorship'))
    expect(win.openlp[0]).toBe(path.join('C:\\Users\\Ann\\AppData\\Roaming', 'openlp', 'data', 'songs'))
    expect(win.propresenter).toContain(path.join('C:\\Users\\Ann\\AppData\\Roaming', 'RenewedVision', 'ProPresenter'))
    const mac = knownRoots({}, '/Users/ann', 'darwin')
    expect(mac.easyworship).toEqual([])
    expect(mac.openlp[0]).toBe(path.join('/Users/ann', 'Library', 'Application Support', 'openlp', 'data', 'songs'))
    expect(mac.propresenter[0]).toBe(path.join('/Users/ann', 'Documents', 'ProPresenter'))
  })

  it('reports each library it finds in words, with the files the importer should read', () => {
    const songs = touch('ew/Default/v6.1/Databases/Data/Songs.db')
    const words = touch('ew/Default/v6.1/Databases/Data/SongWords.db')
    const picture = touch('ew/Default/Resources/Images/sky.jpg')
    touch('ew/Default/Resources/Videos/readme.txt') // not media
    touch('ew/Other/v6.1/Databases/Data/Songs.db') // half a pair: no SongWords.db
    const openlp = touch('openlp/songs.sqlite')
    const pro = touch('pp/Libraries/Default/Sunday.pro')
    const clip = touch('pp/Media/loop.mp4')
    touch('pp/Media/notes.docx')
    const roots: FinderRoots = { ...empty(), easyworship: [path.join(dir, 'ew')], openlp: [path.join(dir, 'openlp')], propresenter: [path.join(dir, 'pp'), path.join(dir, 'missing')], mediashout: [path.join(dir, 'nowhere')] }
    const counts: Record<string, number> = { [songs]: 223, [openlp]: 175 }
    const found = scanLibraries(roots, (file) => counts[file])
    expect(found.map(library => [library.app, library.summary])).toEqual([
      ['easyworship', '223 songs, 1 picture or video'],
      ['openlp', '175 songs'],
      ['propresenter', '1 presentation, 1 picture or video'],
    ])
    expect(found[0]).toMatchObject({ files: [songs, words], media: [picture], location: path.join(dir, 'ew', 'Default') })
    expect(found[2]).toMatchObject({ files: [pro], media: [clip] })
  })

  it('says "a song library" when it cannot count, and finds nothing where there is nothing', () => {
    touch('ew/Default/v6.1/Databases/Data/Songs.db')
    touch('ew/Default/v6.1/Databases/Data/SongWords.db')
    const found = scanLibraries({ ...empty(), easyworship: [path.join(dir, 'ew')] }, () => { throw new Error('no sqlite here') })
    expect(found[0].summary).toBe('a song library')
    expect(scanLibraries(empty())).toEqual([])
  })
})
