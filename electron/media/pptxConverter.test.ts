import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { convertPresentationToImages, needsUhd } from './pptxConverter'

const worker = path.resolve('electron/media/slideWorker.mjs')
const execPath: string = createRequire(import.meta.url)('electron')
const fixture = (ext: string) => path.resolve('electron/media/fixtures/sunday.' + ext)
const dimensions = (file: string) => {
  const bytes = fs.readFileSync(file)
  expect(bytes.subarray(1, 4).toString()).toBe('PNG')
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}

describe('offline presentation import', () => {
  let library: string
  beforeEach(() => { library = fs.mkdtempSync(path.join(os.tmpdir(), 'Slide library # ')) })
  afterEach(() => { fs.rmSync(library, { recursive: true, force: true }) })

  it('uses physical display resolution including scaling and rotation', () => {
    const hd = { size: { width: 1080, height: 1920 }, scaleFactor: 1 }
    expect(needsUhd([hd])).toBe(false)
    expect(needsUhd([hd, { size: { width: 1920, height: 1080 }, scaleFactor: 2 }])).toBe(true)
    expect(needsUhd([])).toBe(false)
  })

  it('renders a PDF directly, preserving aspect, page text, thumbnails and order', async () => {
    const file = path.join(library, 'A #1.PDF')
    fs.copyFileSync(fixture('pdf'), file)
    const progress: number[][] = []
    const deck = await convertPresentationToImages(file, library, {
      worker, execPath, uhd: true, onProgress: (page, total) => progress.push([page, total]),
    })
    expect(progress).toEqual([[1, 2], [2, 2]])
    expect(deck.slideTexts).toEqual(['Welcome', 'See you on Sunday'])
    expect(deck.slides.map(dimensions)).toEqual([[2880, 2160], [2880, 2160]])
    expect(deck.thumbnailPaths.map(dimensions)).toEqual([[288, 216], [288, 216]])
    expect(fs.readFileSync(file)).toEqual(fs.readFileSync(fixture('pdf')))
  }, 60_000)

  it('renders real PPTX offline and omits its hidden middle page and private notes', async () => {
    const deck = await convertPresentationToImages(fixture('pptx'), library, { worker, execPath, uhd: false })
    expect(deck.slides.map(dimensions)).toEqual([[1920, 1080], [1920, 1080]])
    expect(deck.thumbnailPaths.map(dimensions)).toEqual([[384, 216], [384, 216]])
    expect(deck.slideTexts).toEqual(['Welcome SUNDAY / 1', 'See you on Sunday SUNDAY / 3'])
    expect(fs.readdirSync(path.dirname(deck.slides[0]))).toHaveLength(4)
  }, 120_000)

  it('restarts a stalled Office child once and discards its temporary directory', async () => {
    const file = path.join(library, 'stall.cjs')
    const marker = path.join(library, 'attempt')
    fs.writeFileSync(file, `
      const fs = require('node:fs')
      process.on('message', ({ output }) => {
        const marker = require('node:path').join(__dirname, 'attempt')
        if (!fs.existsSync(marker)) return fs.writeFileSync(marker, output)
        process.send({ kind: 'page', page: 1, total: 1 })
        process.send({ kind: 'done', texts: ['Recovered'] }, () => process.exit(0))
      })
      process.send({ kind: 'ready' })
    `)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const job = convertPresentationToImages(fixture('pptx'), library, { worker: file, uhd: false })
      await vi.waitFor(() => expect(fs.existsSync(marker)).toBe(true), { timeout: 5000 })
      vi.advanceTimersByTime(45_000)
      expect((await job).slideTexts).toEqual(['Recovered'])
      expect(fs.existsSync(fs.readFileSync(marker, 'utf-8'))).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  }, 15_000)

  it('rejects unsupported input and removes only its own failed render', async () => {
    const file = path.join(library, 'broken.pptx')
    fs.writeFileSync(file, 'broken')
    await expect(convertPresentationToImages('bad.exe', library, { worker, uhd: false })).rejects.toThrow('Choose a PPTX')
    await expect(convertPresentationToImages(file, library, { worker, uhd: false })).rejects.toThrow('Export it as a PDF')
    expect(fs.readdirSync(library)).toEqual(['broken.pptx'])
  }, 30_000)
})
