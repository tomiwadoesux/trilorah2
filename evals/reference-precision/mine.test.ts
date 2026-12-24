import { expect, it } from 'vitest'
import { countReferences, mine, type Wording } from './mine'

const opening = 'a king built a great house'
const row = (ref: string, text: string, version = 'one'): Wording => ({ ref, version, words: text.split(' ') })

it('counts the same verse in two editions once, even if a phrase repeats', () => {
  const text = opening + ' high on a mountain'
  const rows = [row('A 1:1', text), row('A 1:1', opening + ' and ' + text, 'two')]
  expect(countReferences(rows, opening)).toBe(1)
  expect(mine(rows).shared).toBe(0)
  expect(mine(rows).seeds).toEqual([])
})

it('finds the latest competing continuation across all occurrences and both editions', () => {
  const rows = [
    row('A 1:1', 'then ' + opening + ' close by the sea'),
    row('B 1:1', opening + ' near a narrow river'),
    row('C 1:1', opening + ' close by the gate', 'two'),
    row('A 1:1', opening + ' at the old gate', 'two')
  ]
  const { seeds } = mine(rows)
  expect(seeds.filter(seed => seed.source.ref === 'A 1:1')).toHaveLength(1)
  expect(seeds[0]).toMatchObject({
    opening, continuation: 'close by the sea', referencesAtOpening: 3, firstUniqueWord: 10,
    source: { ref: 'A 1:1' }, rival: { ref: 'C 1:1', version: 'two' }
  })
  expect(countReferences(rows, opening + ' close by the')).toBe(2)
  expect(countReferences(rows, opening + ' close by the sea')).toBe(1)
})

it('never labels a shared continuation or reporting clause as a unique source', () => {
  const full = opening + ' high on a mountain'
  const rows = [row('A', full), row('B', full + ' and the people gathered')]
  expect(mine(rows).seeds.some(s => s.source.ref === 'A')).toBe(false)
  const clause = 'jesus answered and said unto him'
  expect(mine([row('A', clause + ' verily verily i say unto thee'), row('B', clause + ' truly i say to you')]).seeds).toEqual([])
})
