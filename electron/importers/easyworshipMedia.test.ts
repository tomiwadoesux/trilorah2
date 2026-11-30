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
    db.exec('CREATE TABLE media (rowid INTEGER PRIMARY KEY, media_type INTEGER, title TEXT, filename TEXT, start_pos INTEGER, end_pos INTEGER, mute INTEGER, volume INTEGER, repeating INTEGER, tags TEXT)')
    db.prepare('INSERT INTO media (media_type, title, filename, start_pos, end_pos, mute, volume, repeating) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(1, 'Communion', 'communion_loop.mp4', 50000000, 150150000, 0, 60, 1)
    db.prepare('INSERT INTO media (media_type, title, filename, start_pos, end_pos, mute, volume, repeating) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(1, 'Plain', 'plain.mp4', -1, -1, 0, 100, 0)
    db.prepare('INSERT INTO media (media_type, title, filename, start_pos, end_pos, mute, volume, repeating) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(2, 'Sky', 'sky.jpg', -1, -1, 1, 100, 1)
    db.close()
    expect((await detect({ name: 'Media.db', file })).kind).toBe('ew-media')
    const playback = parseEasyWorshipMedia(file)
    expect(playback.get('communion_loop.mp4')).toEqual({ loop: true, start: 5, end: 15.015, volume: 0.6 })
    expect(playback.has('plain.mp4')).toBe(false)

    const clip = path.join(directory, 'Communion_Loop.mp4'), other = path.join(directory, 'plain.mp4'), picture = path.join(directory, 'sky.jpg')
    await Promise.all([fs.writeFile(clip, 'clip'), fs.writeFile(other, 'clip'), fs.writeFile(picture, 'png')])
    const result = await convertForeign([file, clip, other, picture]); converted.push(result.directory)
    const media = result.manifest.categories.media!
    expect(media.find(item => item.label === 'Communion_Loop.mp4')!.data.playback).toEqual({ loop: true, start: 5, end: 15.015, volume: 0.6 })
    expect(media.find(item => item.label === 'plain.mp4')!.data).not.toHaveProperty('playback')
    // A picture has nothing to play, whatever Media.db says.
    expect(media.find(item => item.label === 'sky.jpg')!.data).not.toHaveProperty('playback')
    expect(result.warnings.some(warning => /1 clip\(s\) keep EasyWorship/.test(warning))).toBe(true)
  })
})
