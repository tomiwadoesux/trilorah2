import { describe, expect, it } from 'vitest'
import { fillText, perform, verify, type Inspector } from './runner'
import { parseRecipe } from './schema'

const recipe = parseRecipe({
  format: 1,
  platform: 'macos',
  app: { id: 'com.example.slides', name: 'Slides' },
  abilities: {
    find: [{ path: '0/3', role: 'AXTextField', name: 'search', label: 'the search box', action: { do: 'type', text: '$query', submit: true } }],
    show: [{ path: '0/9', role: 'AXButton', name: 'Go Live', label: 'the Go Live button', action: { do: 'press' } }],
    clear: [{ action: { do: 'menu', path: 'Screen>Clear' } }],
  },
  taught: { by: 'operator', at: '2026-11-10T12:00:00Z' },
})!

/** An inspector that answers from a script and remembers what it was asked. */
function fake(answers: Record<string, { ok: boolean; count?: number; error?: string }>) {
  const calls: string[][] = []
  const inspector: Inspector = {
    async run(args) {
      calls.push(args)
      const key = `${args[0]} ${args.slice(2).join(' ')}`
      const hit = Object.entries(answers).find(([k]) => key.startsWith(k))
      return hit ? hit[1] : { ok: true, count: 1 }
    },
  }
  return { inspector, calls }
}

describe('recipe runner', () => {
  it('verify is green when every control resolves to exactly one element, and never presses', async () => {
    const { inspector, calls } = fake({})
    const report = await verify(recipe, inspector)
    // the legacy 'find' ability parses into findVerse AND findSong, so four lookups
    expect(report).toEqual({ ok: true, checked: 4, broken: [], healed: [] })
    expect(calls.every((c) => c[0] === 'find')).toBe(true)
  })

  it('verify names the broken step in the operator\'s words', async () => {
    // Gone by every cue: the path and the name alone both find nothing, so there is nothing to heal with.
    const { inspector } = fake({ 'find path:0/9': { ok: true, count: 0 }, 'find role:AXButton name:Go Live': { ok: true, count: 0 } })
    const report = await verify(recipe, inspector)
    expect(report.ok).toBe(false)
    expect(report.broken).toEqual([{ ability: 'show', index: 0, ok: false, label: 'the Go Live button', problem: 'no control matches any more' }])
  })

  it('perform runs the steps with the moment\'s words filled in', async () => {
    const { inspector, calls } = fake({})
    const result = await perform(recipe, 'findVerse', inspector, { query: 'John 3:16' })
    expect(result.ok).toBe(true)
    expect(calls[0]).toEqual(['type', 'com.example.slides', 'path:0/3', 'role:AXTextField', 'name:search', '--text', 'John 3:16', '--submit'])
  })

  it('verify leaves the put-back control alone: it is only there after a take', async () => {
    const taught = parseRecipe({
      format: 1, platform: 'windows', app: { id: 'EasyWorship.exe', name: 'EasyWorship' },
      abilities: {
        show: [{ role: 'Pane', name: 'Go Live', action: { do: 'press' } }],
        restore: [{ role: 'Pane', class: 'TsdSpeedButton', name: 'Go Back', action: { do: 'press', via: 'message' } }],
      },
      taught: { by: 'trilorah', at: '2026-11-28T00:00:00Z' },
    })!
    const { inspector, calls } = fake({})
    const report = await verify(taught, inspector)
    expect(report.ok).toBe(true)
    expect(calls.some((c) => c.includes('name:Go Back'))).toBe(false)
  })

  it('perform hands a step to the control as messages when the recipe says so', async () => {
    // Nothing is clicked on screen: the step names the pane the control is in and which of the pair it is.
    const quiet = parseRecipe({
      format: 1, platform: 'windows', app: { id: 'EasyWorship.exe', name: 'EasyWorship' },
      abilities: {
        show: [{ role: 'Pane', class: 'TsdSpeedButton', name: 'Go Live', action: { do: 'press', via: 'message' } }],
        next: [{ role: 'Pane', class: 'TsdImageButton', within: 'TFrame_LivePreview', which: 'rightmost', action: { do: 'press', via: 'message' } }],
        findVerse: [{ role: 'Pane', class: 'TsdCustomIncEdit', within: 'TFrame_SearchLocateBar', action: { do: 'type', text: '$query', via: 'message' } }],
      },
      taught: { by: 'trilorah', at: '2026-11-27T00:00:00Z' },
    })!
    const { inspector, calls } = fake({})
    expect((await perform(quiet, 'next', inspector)).ok).toBe(true)
    expect(calls[0]).toEqual(['press', 'EasyWorship.exe', 'role:Pane', 'class:TsdImageButton', 'within:TFrame_LivePreview', 'which:rightmost', '--action', 'message'])
    await perform(quiet, 'findVerse', inspector, { query: 'John 3:16' })
    expect(calls[1]).toEqual(['type', 'EasyWorship.exe', 'role:Pane', 'class:TsdCustomIncEdit', 'within:TFrame_SearchLocateBar', '--text', 'John 3:16', '--message'])
    // A class alone, with no pane to look in, is still not something to aim at.
    expect(parseRecipe({ format: 1, platform: 'windows', app: { id: 'a.exe', name: 'A' }, abilities: { show: [{ role: 'Pane', class: 'TsdImageButton', action: { do: 'press' } }] }, taught: { by: 't', at: '2026-11-27T00:00:00Z' } })).toBeNull()
  })

  it('perform asks for the side of a control when the step names one', async () => {
    const arrows = parseRecipe({
      format: 1, platform: 'windows', app: { id: 'EasyWorship.exe', name: 'EasyWorship' },
      abilities: {
        show: [{ role: 'Pane', name: 'Go Live', action: { do: 'press' } }],
        next: [{ path: '0/1/9', role: 'Pane', class: 'TsdPanel', action: { do: 'press', at: 'right' } }],
        previous: [{ path: '0/1/9', role: 'Pane', class: 'TsdPanel', action: { do: 'press', at: 'left' } }],
      },
      taught: { by: 'trilorah', at: '2026-11-23T00:00:00Z' },
    })!
    const { inspector, calls } = fake({})
    expect((await perform(arrows, 'next', inspector)).ok).toBe(true)
    expect(calls[0]).toEqual(['press', 'EasyWorship.exe', 'path:0/1/9', 'role:Pane', 'class:TsdPanel', '--at', 'right'])
    await perform(arrows, 'previous', inspector)
    expect(calls[1].slice(-2)).toEqual(['--at', 'left'])
    await perform(arrows, 'show', inspector)
    expect(calls[2]).toEqual(['press', 'EasyWorship.exe', 'role:Pane', 'name:Go Live'])
    const clicky = parseRecipe({
      format: 1, platform: 'windows', app: { id: 'MediaShout 7.exe', name: 'MediaShout' },
      abilities: { show: [{ role: 'Button', name: 'Bibles', action: { do: 'press', via: 'click' } }] },
      taught: { by: 'trilorah', at: '2026-11-23T00:00:00Z' },
    })!
    await perform(clicky, 'show', inspector)
    expect(calls[3]).toEqual(['press', 'MediaShout 7.exe', 'role:Button', 'name:Bibles', '--action', 'click'])
  })

  it('perform stops at the first failing step and says which', async () => {
    const { inspector } = fake({ 'press path:0/9': { ok: false, error: '"Go Live" is disabled right now' } })
    const result = await perform(recipe, 'show', inspector)
    expect(result.ok).toBe(false)
    expect(result.failed).toMatchObject({ ability: 'show', index: 0, label: 'the Go Live button', problem: '"Go Live" is disabled right now' })
  })

  it('an ability the app was never taught is refused, not improvised', async () => {
    const result = await perform(recipe, 'next', fake({}).inspector)
    expect(result.ok).toBe(false)
    expect(result.failed?.problem).toContain('never taught how to next')
  })

  it('fills the two placeholders and leaves other text alone', () => {
    expect(fillText('$reference in $query', { reference: 'Psalm 23', query: 'shepherd' })).toBe('Psalm 23 in shepherd')
    expect(fillText('plain', {})).toBe('plain')
  })
})

describe('a trail with enroute steps', () => {
  const trailed = parseRecipe({
    format: 1, platform: 'macos', app: { id: 'com.example.slides', name: 'Slides' },
    abilities: {
      show: [{ path: '0/9', role: 'AXButton', name: 'Go Live', action: { do: 'press' } }],
      findVerse: [
        { path: '0/1/2', role: 'AXRadioButton', name: 'Scriptures', label: 'on the way: Scriptures', enroute: true, action: { do: 'press' } },
        { path: '0/3', role: 'AXTextField', name: 'search', label: 'the verse search box', action: { do: 'type', text: '$query', submit: true } },
      ],
    },
    taught: { by: 'operator', at: '2026-11-10T12:00:00Z' },
  })!

  it('perform goes straight to a reachable target, never re-pressing the way there', async () => {
    const { inspector, calls } = fake({})
    const result = await perform(trailed, 'findVerse', inspector, { query: 'John 3:16' })
    expect(result.ok).toBe(true)
    // one look, then the type — the Scriptures tab was not pressed again
    expect(calls.map((c) => c[0])).toEqual(['find', 'type'])
  })

  it('perform walks the trail when the target is hidden', async () => {
    const { inspector, calls } = fake({ 'find path:0/3': { ok: true, count: 0 }, 'find role:AXTextField name:search': { ok: true, count: 0 } })
    // the look fails, and so do its two healing tries (by name alone, by path alone), so every step runs: press the tab, then type into the box
    const result = await perform(trailed, 'findVerse', inspector, { query: 'John 3:16' })
    expect(result.ok).toBe(true)
    expect(calls.map((c) => c[0])).toEqual(['find', 'find', 'find', 'press', 'type'])
  })

  it('verify passes a hidden target while its door is still there, and names it when both are gone', async () => {
    const boxHidden = { 'find path:0/3': { ok: true, count: 0 }, 'find role:AXTextField name:search': { ok: true, count: 0 } }
    const hidden = await verify(trailed, fake(boxHidden).inspector)
    expect(hidden.ok).toBe(true)
    const gone = await verify(trailed, fake({ ...boxHidden, 'find path:0/1/2': { ok: true, count: 0 }, 'find role:AXRadioButton name:Scriptures': { ok: true, count: 0 } }).inspector)
    expect(gone.ok).toBe(false)
    expect(gone.broken[0].problem).toContain('the way there is gone too')
  })
})

describe('healing: the other cues still agree', () => {
  // The Go Live step is path:0/9 role:AXButton name:Go Live. An update moved it in the tree.
  const moved = { 'find path:0/9 role:AXButton name:Go Live': { ok: true, count: 0 }, 'find role:AXButton name:Go Live': { ok: true, count: 1 } }

  it('verify passes a step whose path went stale when the name alone still finds one control, and says so', async () => {
    const { inspector, calls } = fake(moved)
    const report = await verify(recipe, inspector)
    expect(report.ok).toBe(true)
    expect(report.broken).toEqual([])
    expect(report.healed).toEqual([{ ability: 'show', index: 0, label: 'the Go Live button', dropped: 'path', using: ['role:AXButton', 'name:Go Live'] }])
    expect(calls.filter((c) => c[0] === 'find').map((c) => c.slice(2).join(' '))).toContain('role:AXButton name:Go Live')
  })

  it('stays broken when the remaining cues find two controls, or none', async () => {
    const two = await verify(recipe, fake({ 'find path:0/9 role:AXButton name:Go Live': { ok: true, count: 0 }, 'find role:AXButton name:Go Live': { ok: true, count: 2 }, 'find path:0/9 role:AXButton': { ok: true, count: 0 } }).inspector)
    expect(two.broken[0]).toMatchObject({ ability: 'show', problem: 'no control matches any more' })
    expect(two.healed).toEqual([])
  })

  it('tries the brittle cue first: a renamed button is found by its path', async () => {
    const renamed = { 'find path:0/9 role:AXButton name:Go Live': { ok: true, count: 0 }, 'find role:AXButton name:Go Live': { ok: true, count: 0 }, 'find path:0/9 role:AXButton': { ok: true, count: 1 } }
    const report = await verify(recipe, fake(renamed).inspector)
    expect(report.healed[0]).toMatchObject({ dropped: 'name', using: ['path:0/9', 'role:AXButton'] })
  })

  it('perform presses by the other cues when the full set finds nothing, and reports the heal', async () => {
    const { inspector, calls } = fake({ 'press path:0/9 role:AXButton name:Go Live': { ok: false, error: 'nothing matches path:0/9 role:AXButton name:Go Live' }, 'find path:0/9 role:AXButton name:Go Live': { ok: true, count: 0 }, 'find role:AXButton name:Go Live': { ok: true, count: 1 } })
    const result = await perform(recipe, 'show', inspector)
    expect(result.ok).toBe(true)
    expect(result.healed).toEqual([{ ability: 'show', index: 0, label: 'the Go Live button', dropped: 'path', using: ['role:AXButton', 'name:Go Live'] }])
    expect(calls.at(-1)).toEqual(['press', 'com.example.slides', 'role:AXButton', 'name:Go Live'])
  })

  it('perform does not heal a press refused for another reason', async () => {
    const { inspector, calls } = fake({ 'press path:0/9 role:AXButton name:Go Live': { ok: false, error: '"the Go Live button" is disabled right now' } })
    const result = await perform(recipe, 'show', inspector)
    expect(result.ok).toBe(false)
    expect(result.failed?.problem).toContain('disabled')
    expect(calls.filter((c) => c[0] === 'find')).toEqual([])
  })
})
