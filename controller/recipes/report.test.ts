import { describe, expect, it } from 'vitest'
import { buildReport, detailForRecipe, reportUrl, sendReport } from './report'
import type { LoadedRecipe } from './store'

const loaded: LoadedRecipe = {
  id: 'app:EasyWorship.exe', source: 'catalog', file: 'x.json',
  recipe: {
    format: 1, platform: 'windows', app: { id: 'EasyWorship.exe', name: 'EasyWorship', version: '7.4.2.12', versions: '7.x' }, revision: 1,
    abilities: { show: [{ name: 'Go Live', action: { do: 'press' } }], next: [{ name: 'Next', action: { do: 'press' } }] },
    taught: { by: 'trilorah', at: '2026-11-30T00:00:00.000Z' },
  },
}

describe('a verify report', () => {
  it('carries the app, the recipe and the broken steps, and nothing about the church', () => {
    const detail = detailForRecipe(loaded, '7.4.2.12', [{ ability: 'next', label: 'the next arrow', problem: 'no control matches any more' }])
    const report = buildReport(detail, false, { platform: 'win32', trilorahVersion: '0.4.18', now: new Date('2026-11-30T20:00:00.000Z') })
    expect(report).toEqual({
      format: 1, at: '2026-11-30T20:00:00.000Z', platform: 'windows', trilorahVersion: '0.4.18',
      app: { id: 'EasyWorship.exe', name: 'EasyWorship', version: '7.4.2.12' },
      recipe: { source: 'catalog', revision: 1, versions: '7.x', abilities: ['show', 'next'] },
      ok: false,
      broken: [{ ability: 'next', label: 'the next arrow', problem: 'no control matches any more' }],
    })
    expect(JSON.stringify(report)).not.toMatch(/church|account|slug|email/i)
  })

  it('clips long words and long lists so a report stays small', () => {
    const detail = detailForRecipe(loaded, undefined, Array.from({ length: 50 }, (_, i) => ({ ability: 'show', problem: 'p'.repeat(1000) + i })))
    const report = buildReport(detail, false, { platform: 'darwin', trilorahVersion: 'v'.repeat(100) })
    expect(report.platform).toBe('macos')
    expect(report.broken).toHaveLength(32)
    expect(report.broken[0].problem).toHaveLength(400)
    expect(report.trilorahVersion).toHaveLength(40)
    expect(report.app.version).toBeUndefined()
  })

  it('posts to the website that serves the catalogue and says in a line when it could not', async () => {
    expect(reportUrl('https://trilorah.com/')).toBe('https://trilorah.com/api/recipes/report')
    expect(reportUrl('')).toBe('https://trilorah.com/api/recipes/report')
    const report = buildReport(detailForRecipe(loaded, '7', []), true, { platform: 'win32', trilorahVersion: '0.4.18' })
    const sent: Array<{ url: string; body: string }> = []
    const ok = await sendReport('https://example.test/api/recipes/report', report, { fetch: async (url, init) => { sent.push({ url, body: init.body }); return { ok: true, status: 202 } } })
    expect(ok).toEqual({ ok: true })
    expect(JSON.parse(sent[0].body).ok).toBe(true)
    expect(await sendReport('https://example.test/r', report, { fetch: async () => ({ ok: false, status: 503 }) })).toEqual({ ok: false, problem: 'https://example.test/r answered 503' })
    expect((await sendReport('https://example.test/r', report, { fetch: async () => { throw new Error('ENOTFOUND') } })).problem).toBe('ENOTFOUND')
  })
})
