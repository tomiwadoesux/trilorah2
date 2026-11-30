import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseEasyWorshipMedia } from './easyworship'
import { convertForeign } from './foreignImport'
import { detect } from './generic'

// better-sqlite3 is compiled for Electron's ABI; under plain Node these cases run only when the module loads.
const Database: typeof import('better-sqlite3') | undefined = (() => { try { const loaded = createRequire(import.meta.url)('better-sqlite3'); new loaded(':memory:').close(); return loaded } catch { return undefined } })()
const sqliteIt = Database ? it : it.skip

let directory: string
const converted: string[] = []
beforeEach(async () => { directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ew-media-test-')) })
afterEach(async () => { for (const dir of [directory, ...converted.splice(0)]) await fs.rm(dir, { force: true, recursive: true }) })

describe('EasyWorship Media.db', () => {
  sqliteIt('is told apart by its columns and dresses the matching clips with repeat, trim and volume', async () => {
    const file = path.join(directory, 'Media.db')
    const db = new Database!(file)
    db.exec('CREATE TABLE media (rowid INTEGER PRIMARY KEY, media_type INTEGER, title TEXT, filename TEXT, folder TEXT, start_pos INTEGER, end_pos INTEGER, mute INTEGER, volume INTEGER, repeating INTEGER, tags TEXT)')
    const insert = db.prepare('INSERT INTO media (media_type, title, filename, folder, start_pos, end_pos, mute, volume, repeating, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    insert.run(1, 'Communion', 'communion_loop.mp4', 'Communion', 50000000, 150150000, 0, 60, 1, 'bread,cup,communion')
    insert.run(1, 'Plain', 'plain.mp4', '', -1, -1, 0, 100, 0, '')
    insert.run(2, 'Sky', 'sky.jpg', 'Communion', -1, -1, 1, 100, 1, 'sky')
    db.close()
    expect((await detect({ name: 'Media.db', file })).kind).toBe('ew-media')
    const infos = parseEasyWorshipMedia(file)
    expect(infos.get('communion_loop.mp4')).toEqual({ playback: { loop: true, start: 5, end: 15.015, volume: 0.6 }, tags: ['bread', 'cup', 'communion'], folder: 'Communion' })
    expect(infos.get('plain.mp4')).toEqual({ tags: [], folder: '' })

    const clip = path.join(directory, 'Communion_Loop.mp4'), other = path.join(directory, 'plain.mp4'), picture = path.join(directory, 'sky.jpg')
    await Promise.all([fs.writeFile(clip, 'clip'), fs.writeFile(other, 'clip'), fs.writeFile(picture, 'png')])
    const result = await convertForeign([file, clip, other, picture]); converted.push(result.directory)
    const media = result.manifest.categories.media!
    expect(media.find(item => item.label === 'Communion_Loop.mp4')!.data.playback).toEqual({ loop: true, start: 5, end: 15.015, volume: 0.6 })
    expect(media.find(item => item.label === 'plain.mp4')!.data).not.toHaveProperty('playback')
    // A picture has nothing to play, whatever Media.db says; its tags and folder still come along.
    const sky = media.find(item => item.label === 'sky.jpg')!
    expect(sky.data).not.toHaveProperty('playback')
    expect(sky.data.tags).toEqual(['sky'])
    expect(result.warnings.some(warning => /1 clip\(s\) keep EasyWorship/.test(warning))).toBe(true)
    // EasyWorship's folder becomes a media folder, holding both files by their new ids.
    const folders = result.manifest.categories.folders!
    expect(folders).toHaveLength(1)
    expect(folders[0].data.libraryId).toBe('media')
    expect(folders[0].data.folders.map((f: { name: string }) => f.name)).toEqual(['Communion'])
    const clipId = media.find(item => item.label === 'Communion_Loop.mp4')!.id
    expect(folders[0].data.items).toEqual({ [clipId]: 'foreign-folder-0', [sky.id]: 'foreign-folder-0' })
    expect(result.warnings.some(warning => /2 media file\(s\) keep EasyWorship's tags, and 1 EasyWorship folder/.test(warning))).toBe(true)
  })
})
