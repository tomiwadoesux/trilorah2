import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('which edition this is', () => {
  let dir: string
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trilorah-edition-')); vi.resetModules() })
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); delete process.env.TRILORAH_EDITION })

  it('is the full app unless told otherwise', async () => {
    const { edition, editionName } = await import('./edition')
    expect(edition(dir)).toBe('full')
    expect(editionName()).toBe('Trilorah')
  })

  it('reads the Listen installer\'s edition.json beside the app', async () => {
    fs.writeFileSync(path.join(dir, 'edition.json'), JSON.stringify({ edition: 'listen' }))
    const { edition, editionName } = await import('./edition')
    expect(edition(dir)).toBe('listen')
    expect(editionName()).toBe('Trilorah Listen')
  })

  it('lets the environment say, for npm run dev:listen', async () => {
    process.env.TRILORAH_EDITION = 'listen'
    const { edition } = await import('./edition')
    expect(edition(dir)).toBe('listen')
  })
})
