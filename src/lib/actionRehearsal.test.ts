import { describe, expect, it } from 'vitest'
import { Library, sameSlide } from '../design/screens/action/readings'
import { start, transport } from '../design/screens/action/transport'

const psalm = { book: 18, chapter: 23, version: 'KJV' }
const john = { book: 42, chapter: 3, version: 'KJV' }

function sample(prefix: string) {
  const data: string[][][] = []
  for (const { book, chapter } of [psalm, john]) {
    data[book] = []
    data[book][chapter] = Array.from({ length: 20 }, (_, index) => index ? prefix + ' line ' + index : '')
    data[book][chapter + 1] = ['', 'Next chapter']
  }
  return data
}

const library = new Library({ KJV: sample('A'), WEB: sample('B') })
const previous = library.read(psalm, 1)!
const live = library.read(psalm, 2)!
const next = library.read(psalm, 3)!
const ready = library.read(john, 16)!
const initial = start(live, ready, previous)

describe('Action rehearsal', () => {
  it('steps Live and undoes independently of the prepared verse', () => {
    const stepped = transport(initial, { kind: 'step', item: next })
    expect(stepped.live).toBe(next)
    expect(stepped.ready).toBe(ready)
    const restored = transport(stepped, { kind: 'undo', item: stepped.back.at(-1)! })
    expect(restored.live).toBe(live)
    expect(restored.ready).toBe(ready)
    expect(restored.history).toEqual([live, next, live, previous])
  })

  it('consumes Ready only on the identical slide', () => {
    const atNext = start(live, next, previous)
    expect(transport(atNext, { kind: 'step', item: library.adjacent(live, 1, [])! }).ready).toBeNull()
    const otherVersion = library.translate(next, 'WEB')!
    expect(transport(atNext, { kind: 'step', item: otherVersion }).ready).toBe(next)
    expect(sameSlide(next, { ...next, slide: { ...next.slide, lines: [{ version: 'KJV', text: 'Different' }] } })).toBe(false)
  })

  it('does not allow a stale send to replace a newer choice', () => {
    const changed = transport(initial, { kind: 'prepare', item: next })
    expect(transport(changed, { kind: 'send', item: ready })).toBe(changed)
    const sent = transport(changed, { kind: 'send', item: next })
    expect(sent.live).toBe(next)
    expect(sent.ready).toBeNull()
    expect(transport(sent, { kind: 'send', item: next })).toBe(sent)
  })

  it('retains Ready, Live and undo history after failure until an explicit retry', () => {
    const armed = transport(initial, { kind: 'fault' })
    const failed = transport(armed, { kind: 'send', item: ready })
    expect(failed.live).toBe(live)
    expect(failed.ready).toBe(ready)
    expect(failed.back).toBe(initial.back)
    const retried = transport(failed, failed.failed!)
    expect(retried.live).toBe(ready)
    expect(retried.ready).toBeNull()
  })

  it('never replays a send on reconnect', () => {
    const offline = transport(initial, { kind: 'connection' })
    const refused = transport(offline, { kind: 'send', item: ready })
    expect(transport(refused, { kind: 'connection' })).toEqual(initial)
  })

  it('keeps both readings when the text is hidden and restored', () => {
    const blank = transport(initial, { kind: 'display', mode: 'clear' })
    expect(blank.ready).toBe(ready)
    expect(transport(blank, { kind: 'display', mode: 'live' })).toEqual(initial)
  })

  it('steps through pages, then verses, then chapters without changing the other reading', () => {
    const range = library.read(psalm, 13, 18)!
    const page = library.adjacent(range, 1, [])!
    expect(page.slide.index).toBe(2)
    expect(page.range).toBe(range.range)
    expect(sameSlide(range, page)).toBe(false)
    expect(library.adjacent(page, -1, [])).toEqual(range)
    const last = library.adjacent(page, 1, [])!
    expect(last.first).toBe(19)
    expect(library.adjacent(last, 1, [])!.title).toBe('Psalm 24:1')
    expect(transport(start(range, ready, previous), { kind: 'step', item: page }).ready).toBe(ready)
  })
})

