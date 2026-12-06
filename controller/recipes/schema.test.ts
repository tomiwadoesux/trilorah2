import { describe, expect, it } from 'vitest'
import { cuesFromWatch, doorOf, parseRange, parseRecipe, selectorWords, unexplainedDoors, versionMatches, worstDoor } from './schema'

const good = {
  format: 1,
  platform: 'macos',
  app: { id: 'com.apple.TextEdit', name: 'TextEdit' },
  abilities: {
    find: [{ path: '0/6', role: 'AXComboBox', name: 'font size', action: { do: 'type', text: '$query', submit: true } }],
    show: [{ path: '0/1/0', role: 'AXCheckBox', name: 'bold', action: { do: 'press' } }],
    clear: [{ action: { do: 'menu', path: 'Edit>Select All' } }, { action: { do: 'key', keys: 'delete' } }],
  },
  taught: { by: 'operator', at: '2026-11-10T12:00:00Z' },
}

describe('recipes', () => {
  it('accepts a taught recipe and keeps every cue', () => {
    const r = parseRecipe(good)
    expect(r?.abilities.show?.[0]).toMatchObject({ path: '0/1/0', role: 'AXCheckBox', name: 'bold' })
    expect(r?.taught.by).toBe('operator')
  })

  it('refuses a recipe that cannot put anything on the screen', () => {
    expect(parseRecipe({ ...good, abilities: { clear: good.abilities.clear } })).toBeNull()
  })

  it('refuses a press with nothing to aim at, and unknown actions', () => {
    expect(parseRecipe({ ...good, abilities: { show: [{ action: { do: 'press' } }] } })).toBeNull()
    expect(parseRecipe({ ...good, abilities: { show: [{ name: 'x', action: { do: 'launch-missiles' } }] } })).toBeNull()
  })

  it('turns a watch record into cues, and cues into selector words with the path first', () => {
    const cues = cuesFromWatch({ path: '0/1/0', role: 'AXCheckBox', description: 'bold', actions: ['AXPress'] }, 'the bold button')
    expect(cues).toEqual({ path: '0/1/0', role: 'AXCheckBox', name: 'bold', label: 'the bold button' })
    expect(selectorWords(cues)).toEqual(['path:0/1/0', 'role:AXCheckBox', 'name:bold'])
  })

  it('keeps the Windows window class as a cue, so the Songs tab is not the SONGS heading', () => {
    const cues = cuesFromWatch({ path: '0/1/0/1/0/0/1/1', role: 'Pane', title: 'Songs', class: 'TsdImageButton', id: '69754' }, 'the Songs tab')
    expect(cues).toMatchObject({ class: 'TsdImageButton', id: '69754' })
    expect(selectorWords(cues)).toEqual(['path:0/1/0/1/0/0/1/1', 'role:Pane', 'id:69754', 'class:TsdImageButton', 'name:Songs'])
    const r = parseRecipe({ ...good, platform: 'windows', abilities: { show: [{ role: 'Pane', class: 'TsdSpeedButton', name: 'Go Live', action: { do: 'press' } }] } })
    expect(r?.abilities.show?.[0]).toMatchObject({ class: 'TsdSpeedButton', name: 'Go Live' })
  })
})

describe('old recipes', () => {
  it("the four-question days' one 'find' serves as both finds until re-taught", () => {
    const r = parseRecipe(good)
    expect(r?.abilities.findVerse?.[0]).toMatchObject({ path: '0/6' })
    expect(r?.abilities.findSong?.[0]).toMatchObject({ path: '0/6' })
    expect((r?.abilities as Record<string, unknown>)?.find).toBeUndefined()
  })

  it('an explicit findVerse wins over a lingering find key', () => {
    const both = { ...good, abilities: { ...good.abilities, findVerse: [{ path: '0/7', role: 'AXTextField', name: 'verses', action: { do: 'type', text: '$query' } }] } }
    expect(parseRecipe(both)?.abilities.findVerse?.[0]).toMatchObject({ path: '0/7' })
    expect(parseRecipe(both)?.abilities.findSong?.[0]).toMatchObject({ path: '0/6' })
  })
})

describe('version ranges', () => {
  it('reads the ranges a catalogue entry may carry', () => {
    expect(versionMatches('>=7 <8', '7.4.2.12')).toBe(true)
    expect(versionMatches('>=7 <8', '8.0.0')).toBe(false)
    expect(versionMatches('>=7 <8', '6.9')).toBe(false)
    expect(versionMatches('7.x', '7.0.1')).toBe(true)
    expect(versionMatches('7.x', '17.0')).toBe(false)
    expect(versionMatches('7.4', '7.4.9')).toBe(true)
    expect(versionMatches('6.1 - 6.4', '6.4.3')).toBe(true)
    expect(versionMatches('6.1 - 6.4', '6.5')).toBe(false)
    expect(versionMatches('=2026.1.14', '2026.1.14')).toBe(true)
    expect(versionMatches('>=7', 'v7.7.1 (64-bit)')).toBe(true)
  })

  it('no range is every version; no version fits no range; nonsense fits nothing', () => {
    expect(versionMatches(undefined, '7')).toBe(true)
    expect(versionMatches('7.x', undefined)).toBe(false)
    expect(versionMatches('latest', '7')).toBe(false)
    expect(parseRange('>= <')).toBeNull()
  })

  it("keeps the titles of the app's own windows that may be closed, and drops what is not a title", () => {
    const r = parseRecipe({ ...good, app: { ...good.app, mayClose: ['About EasyWorship', '', 7, 'x'.repeat(200)] } })
    expect(r?.app.mayClose).toEqual(['About EasyWorship'])
    expect(parseRecipe({ ...good, app: { ...good.app, mayClose: 'About' } })?.app.mayClose).toBeUndefined()
    expect(parseRecipe(good)?.app.mayClose).toBeUndefined()
  })

  it('a recipe keeps a well-formed range and revision and drops a malformed one', () => {
    const r = parseRecipe({ ...good, app: { ...good.app, versions: '>=7 <8' }, revision: 3 })
    expect(r?.app.versions).toBe('>=7 <8')
    expect(r?.revision).toBe(3)
    const bad = parseRecipe({ ...good, app: { ...good.app, versions: 'whatever' }, revision: -1 })
    expect(bad?.app.versions).toBeUndefined()
    expect(bad?.revision).toBeUndefined()
  })
})

describe('the ladder of doors', () => {
  const press = (cues: Record<string, unknown>, action: Record<string, unknown> = { do: 'press' }) => ({ ...cues, action } as any)
  it('names the door each step goes through', () => {
    expect(doorOf(press({}, { do: 'key', keys: 'f5' }))).toBe('hotkey')
    expect(doorOf(press({ role: 'Button', name: 'Go Live' }))).toBe('accessible')
    expect(doorOf(press({ id: 'ReferenceSearch' }, { do: 'type', text: '$query' }))).toBe('accessible')
    expect(doorOf(press({ path: '0/1/0/57/0', role: 'Text' }))).toBe('structural')
    expect(doorOf(press({ class: 'TsdSpeedButton', within: 'TFrame_LivePreview' }, { do: 'press', via: 'message' }))).toBe('message')
    expect(doorOf(press({ role: 'Button', name: 'Bibles' }, { do: 'press', via: 'click' }))).toBe('pointer')
    expect(doorOf(press({ role: 'Pane', name: 'arrows' }, { do: 'press', at: 'right' }))).toBe('pointer')
    expect(doorOf(press({}, { do: 'wait', ms: 500 }))).toBeNull()
    expect(worstDoor([press({ name: 'Bibles' }, { do: 'press', via: 'click' }), press({}, { do: 'wait', ms: 1 }), press({ id: 'PART_Editor' }, { do: 'type', text: '$query' })])).toBe('pointer')
  })

  it('asks for a reason once an ability goes below accessible, and keeps a given one', () => {
    const low = { ...good, platform: 'windows', abilities: { show: [{ role: 'Pane', class: 'TsdSpeedButton', name: 'Go Live', action: { do: 'press', via: 'message' } }], next: [{ action: { do: 'key', keys: 'right' } }] } }
    expect(unexplainedDoors(parseRecipe(low)!)).toEqual([{ ability: 'show', door: 'message' }])
    const explained = parseRecipe({ ...low, doors: { show: 'Delphi: the button answers no accessibility action', next: 'ignored: next is a hotkey', nope: 'no such ability' } })!
    expect(explained.doors).toEqual({ show: 'Delphi: the button answers no accessibility action', next: 'ignored: next is a hotkey' })
    expect(unexplainedDoors(explained)).toEqual([])
  })
})
