import { describe, expect, it } from 'vitest'
import { buildSubmission, sendSubmission, submitUrl } from './submit'

const taught = {
  format: 1, platform: 'windows', app: { id: 'Slides.exe', name: 'Slides' },
  abilities: {
    findVerse: [{ role: 'Edit', name: 'Reference', label: 'the reference box', action: { do: 'type', text: '$query', submit: true } }],
    show: [{ role: 'Button', name: 'Go Live', label: 'the Go Live button', action: { do: 'press' } }],
  },
  taught: { by: 'operator', at: '2026-11-30T10:00:00.000Z' },
}

describe('a recipe submission', () => {
  it('carries the recipe, the app and its version, and nothing about the church', () => {
    const s = buildSubmission(taught, { platform: 'win32', trilorahVersion: '0.4.18', appVersion: '2.3.4', rehearsed: true, now: new Date('2026-11-30T20:00:00.000Z') })!
    expect(s.format).toBe(1)
    expect(s.platform).toBe('windows')
    expect(s.app).toEqual({ id: 'Slides.exe', name: 'Slides', version: '2.3.4' })
    expect(s.recipe.abilities.show?.[0]).toMatchObject({ name: 'Go Live' })
    expect(s.rehearsed).toBe(true)
    expect(JSON.stringify(s)).not.toMatch(/church|account|slug|email/i)
  })

  it('refuses what is not a recipe, and a recipe whose typed step carries real words', () => {
    expect(buildSubmission({ hello: 1 }, { platform: 'win32', trilorahVersion: '0.4.18' })).toBeNull()
    const typedWords = { ...taught, abilities: { ...taught.abilities, findVerse: [{ role: 'Edit', name: 'Reference', action: { do: 'type', text: 'Psalm 23 for Sunday' } }] } }
    expect(buildSubmission(typedWords, { platform: 'win32', trilorahVersion: '0.4.18' })).toBeNull()
  })

  it('posts to the site and says in a line when it could not', async () => {
    expect(submitUrl('https://trilorah.com/')).toBe('https://trilorah.com/api/recipes/submit')
    const s = buildSubmission(taught, { platform: 'darwin', trilorahVersion: '0.4.18' })!
    const sent: string[] = []
    expect(await sendSubmission('https://example.test/s', s, { fetch: async (url, init) => { sent.push(init.body); return { ok: true, status: 202 } } })).toEqual({ ok: true })
    expect(JSON.parse(sent[0]).platform).toBe('macos')
    expect(await sendSubmission('https://example.test/s', s, { fetch: async () => ({ ok: false, status: 413 }) })).toEqual({ ok: false, problem: 'the recipe is too large to send' })
    expect((await sendSubmission('https://example.test/s', s, { fetch: async () => { throw new Error('ENOTFOUND') } })).problem).toBe('ENOTFOUND')
  })
})
