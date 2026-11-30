import { describe, expect, it } from 'vitest'
import { rehearse, summarise } from './rehearse'
import type { Inspector } from './runner'
import { parseRecipe } from './schema'

const recipe = parseRecipe({
  format: 1, platform: 'windows', app: { id: 'Slides.exe', name: 'Slides', versions: '1.x' }, revision: 1,
  abilities: {
    findVerse: [{ role: 'Edit', name: 'Reference', action: { do: 'type', text: '$query', submit: true } }],
    show: [{ role: 'Button', name: 'Go Live', action: { do: 'press' } }],
    next: [{ action: { do: 'key', keys: 'right' } }],
    clear: [{ role: 'Button', name: 'Clear', action: { do: 'press' } }],
  },
  taught: { by: 'trilorah', at: '2026-11-30T00:00:00.000Z' },
})!

function fake(fail?: string) {
  const calls: string[][] = []
  const inspector: Inspector = {
    async run(args) {
      calls.push(args)
      if (fail && args[0] !== 'find' && args.includes(fail)) return { ok: false, error: `nothing matches name:${fail}` }
      return { ok: true, count: 1 }
    },
  }
  return { inspector, calls }
}

describe('the standard rehearsal', () => {
  it('verifies, then performs the standard run in order, timing each, and skips what was never taught', async () => {
    const { inspector, calls } = fake()
    let t = 0
    const lines: string[] = []
    const r = await rehearse(recipe, inspector, { now: () => (t += 250), sleep: async () => undefined, say: (l) => lines.push(l) })
    expect(r.ok).toBe(true)
    expect(r.verify.ok).toBe(true)
    expect(r.steps.map((s) => `${s.ability}:${s.outcome}`)).toEqual(['findVerse:ok', 'show:ok', 'next:ok', 'previous:skipped', 'clear:ok'])
    expect(r.steps[0].ms).toBe(250)
    expect(calls.find((c) => c[0] === 'type')).toEqual(['type', 'Slides.exe', 'role:Edit', 'name:Reference', '--text', 'John 3:16-18', '--submit'])
    expect(lines.some((l) => /✓ findVerse 0\.3 s/.test(l))).toBe(true)
    expect(summarise(r, '1.2.3')).toBe('Slides 1.2.3 · passed · findVerse 0.3 s · show 0.3 s · next 0.3 s · previous — · clear 0.3 s')
  })

  it('stops at the first failure and says which step and why', async () => {
    const { inspector, calls } = fake('name:Go Live')
    const r = await rehearse(recipe, inspector, { sleep: async () => undefined, abilities: ['findVerse', 'show', 'clear'] })
    expect(r.ok).toBe(false)
    expect(r.steps.map((s) => s.outcome)).toEqual(['ok', 'failed'])
    expect(r.steps[1].failed?.problem).toMatch(/nothing matches/)
    expect(calls.some((c) => c[0] === 'press' && c.includes('name:Clear'))).toBe(false)
    expect(summarise(r)).toBe('Slides · failed · findVerse 0.0 s · show ✗')
  })

  it('waits for a window the app has open over itself, then goes on', async () => {
    let busyAnswers = 2
    const calls: string[][] = []
    const inspector: Inspector = {
      async run(args) {
        calls.push(args)
        if (args[0] === 'press' && busyAnswers > 0) { busyAnswers--; return { ok: false, error: 'a window is open over the app: "About Slides"', busy: true, window: 'About Slides' } }
        return { ok: true, count: 1 }
      },
    }
    const lines: string[] = []
    let t = 0
    const r = await rehearse(recipe, inspector, { now: () => (t += 100), sleep: async () => undefined, abilities: ['show'], say: (l) => lines.push(l) })
    expect(r.ok).toBe(true)
    expect(lines.filter((l) => /waiting for Slides's "About Slides"/.test(l))).toHaveLength(1)
    expect(calls.filter((c) => c[0] === 'press')).toHaveLength(3)
  })

  it('types the reference it is given', async () => {
    const { inspector, calls } = fake()
    await rehearse(recipe, inspector, { sleep: async () => undefined, abilities: ['findVerse'], reference: 'Psalms 23:1' })
    expect(calls.find((c) => c[0] === 'type')).toContain('Psalms 23:1')
  })
})
