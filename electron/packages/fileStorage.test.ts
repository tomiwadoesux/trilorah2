import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_FILE_WARNINGS, fileSize, fileWarnings, storageTotals } from '../../shared/fileStorage'
import { mediaSizeWarning } from '../media/mediaImport'
import { scanFileStorage, servicesFolder, storageTarget } from './fileStorage'
import { writeTri } from './triArchive'

let root: string, userData: string, documents: string
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'tri-file-storage-'))
  userData = path.join(root, 'profile')
  documents = path.join(root, 'Documents')
  fs.mkdirSync(userData)
})
afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

function create(file: string, bytes: number) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, '')
  fs.truncateSync(file, bytes)
  return file
}
const scan = (services: string[] = [], details = true) =>
  scanFileStorage({ userData, documents, services, warnings: null }, details)
const limits = { fileMb: 5, totalMb: 10 }

describe('storage inventory', () => {
  it('reports a new library without creating any folders', async () => {
    const report = await scan()
    expect(report).toMatchObject({ files: [], warnings: DEFAULT_FILE_WARNINGS, incomplete: false })
    expect(report.folders.every(item => !item.available)).toBe(true)
    expect(fs.readdirSync(root)).toEqual(['profile'])
  })

  it('finds named pictures across services, counts each path once, and counts extracted copies separately', async () => {
    const source = create(path.join(userData, 'media', '281a4fd78b5fb4caacf0.jpg'), 256)
    const picture = { id: 'photo', label: 'Sunday lunch', data: { url: pathToFileURL(source).href } }
    const service = path.join(servicesFolder(documents), 'Spring', 'Sunday.tri')
    const external = path.join(root, 'Away.TRI')
    fs.mkdirSync(path.dirname(service), { recursive: true })
    await writeTri(service, { categories: { media: [picture, { ...picture, id: 'copy' }] } }, 'Sunday')
    fs.copyFileSync(service, external)
    const extracted = create(path.join(userData, 'packages', 'tri-123', 'photo.jpg'), 256)
    const known = [external, service, external]
    const report = await scan(known)
    expect(report.files).toHaveLength(4)
    const packages = report.files.filter(f => f.group === 'services')
    expect(packages).toHaveLength(2)
    for (const file of packages) expect(file.assets).toEqual([{ name: 'Sunday lunch', bytes: 256 }])
    expect(storageTotals(report.files, limits).bytes).toBe(2 * fs.statSync(service).size + 512)
    expect((await scan(known, false)).files.every(item => item.assets === undefined)).toBe(true)
    expect(await storageTarget(report, external)).toBe('file')
    expect(await storageTarget(report, path.dirname(source))).toBe('folder')
    fs.unlinkSync(extracted)
    expect(await storageTarget(report, extracted)).toBeNull()
  })

  it('keeps missing and unreadable packages visible and excludes unrelated, hidden and temporary files', async () => {
    const dir = servicesFolder(documents)
    const invalid = create(path.join(dir, 'Broken.tri'), 6)
    const absent = path.join(root, 'Unplugged.tri')
    const lyric = create(path.join(dir, 'notes.txt'), 500)
    const other = create(path.join(documents, 'Another.tri'), 210)
    create(path.join(userData, 'media', 'picture.123.part.jpg'), 2300)
    create(path.join(userData, 'config.json'), 40)
    create(path.join(userData, 'packages', 'tri-scratch.tmp', 'clip.mp4'), 345)
    create(path.join(userData, 'backgrounds', 'Sky.jpg'), 103)
    create(path.join(userData, 'presentations', 'Sunday', 'slide-4.png'), 12)
    create(path.join(dir, '.Sunday.tri'), 33)
    const report = await scan([absent, lyric])
    expect(report.files.map(file => file.bytes)).toEqual([103, 12, 6, 0])
    expect(report.files[2]).toMatchObject({ path: invalid, problem: 'contents' })
    expect(report.files[3]).toMatchObject({ path: absent, problem: 'unavailable' })
    for (const target of [lyric, other, dir + '/../other', absent, {}, null]) expect(await storageTarget(report, target)).toBeNull()
  })

  it.skipIf(process.platform === 'win32')('does not follow links or reveal a folder replaced by a file', async () => {
    const media = path.join(userData, 'media')
    const other = create(path.join(documents, 'Away', 'image.jpg'), 30)
    fs.mkdirSync(media)
    fs.symlinkSync(other, path.join(media, 'image.jpg'))
    fs.symlinkSync(path.dirname(other), path.join(media, 'link'))
    fs.symlinkSync(path.dirname(other), path.join(userData, 'backgrounds'))
    const report = await scan()
    expect(report.files).toEqual([])
    expect(report.incomplete).toBe(true)
    fs.rmSync(media, { recursive: true })
    create(media, 200)
    expect(await storageTarget(report, media)).toBeNull()
  })

  it('flags the combined total independently at the exact boundary without inflating individual sizes', async () => {
    for (const name of ['a', 'b', 'c', 'd']) create(path.join(userData, 'media', name + '.png'), 2_500_000)
    const report = await scan()
    expect(storageTotals(report.files, limits)).toEqual({ bytes: 10e6, flagged: [], overTotal: true })
    const file = { ...report.files[0], bytes: 5e6 }
    expect(storageTotals([file], limits)).toEqual({ bytes: 5e6, flagged: [file], overTotal: false })
    expect(fileSize(4_999_999)).toBe('4.9 MB')
    expect(fileWarnings({ fileMb: '5', totalMb: -5 })).toEqual(DEFAULT_FILE_WARNINGS)
  })
})

describe('review before copying media', () => {
  it('warns once for a folder of small pictures, ignoring unsupported and repeated paths', async () => {
    const a = create(path.join(root, 'a.jpg'), 4e6)
    const b = create(path.join(root, 'b.jpg'), 4e6)
    create(path.join(root, 'c.jpg'), 2e6)
    create(path.join(root, 'notes.txt'), 8e6)
    expect(await mediaSizeWarning([a, b, a], limits)).toBeNull()
    expect(await mediaSizeWarning([root, a], limits)).toContain('3 files selected · 10 MB')
    expect(fs.readdirSync(userData)).toEqual([])
  })
  it('names each large source and includes the entire selection size', async () => {
    const files = [create(path.join(root, 'Poster.jpg'), 5e6), create(path.join(root, 'Clip.mp4'), 12e6)]
    const text = await mediaSizeWarning(files, limits)
    expect(text).toContain('17 MB')
    expect(text).toContain('Poster.jpg · 5 MB')
    expect(text).toContain('Clip.mp4 · 12 MB')
  })
})
