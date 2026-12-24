import { describe, expect, it } from 'vitest'
import { contextualCaption } from './contextualCaption'

function caption(display: string, reading?: string | string[], isFinal = true, previous?: string) {
  const raw = display.toLowerCase()
  return contextualCaption({ display, raw, corrected: raw, isFinal, reading, previous })
}

describe('English caption context', () => {
  it('leaves the draft alone until there is enough evidence, and honors ASR revisions', () => {
    expect(caption('All these tins', undefined, false)).toBe('All these tins')
    expect(caption('All these tins shall', undefined, false)).toBe('All these tins shall')
    expect(caption('All these tins shall be added', undefined, false)).toBe('All these things shall be added')
    expect(caption('All these tins of milk shall be added.')).toBe('All these tins of milk shall be added.')
    expect(caption('We know that ALL TINS work together for good.')).toBe('We know that ALL THINGS work together for good.')
    expect(caption('I can do all tings through Christ!')).toBe('I can do all things through Christ!')
  })

  it('joins a split word only after an explicit cue', () => {
    expect(caption('Open your buy bulls to Nahum.')).toBe('Open your Bibles to Nahum.')
    expect(caption('Turn in your buy bull.')).toBe('Turn in your Bible.')
    expect(caption('They went to buy bulls for breeding.')).toBe('They went to buy bulls for breeding.')
  })

  it.each([
    ['The Lord is my shepherd, I shall not wand.', 'The Lord is my shepherd, I shall not want.'],
    ['By his stripes we are hill!', 'By his stripes we are healed!'],
    ['Dwelleth in the secret plays of the Most High', 'Dwelleth in the secret place of the Most High'],
    ['That he gave his only begotten sun.', 'That he gave his only begotten Son.'],
    ['Piece I leave with you', 'Peace I leave with you'],
    ['As thou not known,', 'Hast thou not known,'],
    ['We shall never forsake the profet.', 'We shall never forsake the prophet.'],
    ['The Lord is good, a strong hole in the day of trouble.', 'The Lord is good, a strong hold in the day of trouble.'],
    ['The Lord is good, a strong hole in the day of distress.', 'The Lord is good, a stronghold in the day of distress.'],
  ])('aligns only a supported sound-alike in "%s"', (heard, expected) => {
    expect(caption(heard, ['A different verse.', expected])).toBe(expected)
    expect(caption(heard)).toBe(heard)
  })

  it('uses an unfinished prior line as left context and never rewrites that line', () => {
    const reading = 'By his stripes we are healed.'
    expect(caption('we are hill', reading, false, 'By his stripes')).toBe('we are hill')
    expect(caption('we are hill', reading, true, 'By his stripes')).toBe('we are healed')
    expect(caption('we are hill', reading, true, 'By his stripes.')).toBe('we are hill')
    expect(caption('we are hill', reading)).toBe('we are hill')
  })

  it('does not change a paraphrase, an ambiguous word, or a conflicting reading', () => {
    const reading = 'The LORD is good, a strong hold in the day of trouble.'
    expect(caption('The Lord is good, a safe place in difficult times.', reading))
      .toBe('The Lord is good, a safe place in difficult times.')
    expect(caption('All these tins of milk are yours.', 'All these things are yours.')).toBe('All these tins of milk are yours.')
    expect(caption('We bought three tins of milk.')).toBe('We bought three tins of milk.')
    expect(caption('The sun is shining.', 'The Son of God is here.')).toBe('The sun is shining.')
    expect(caption('I shall not wand.', 'I shall not want.')).toBe('I shall not wand.')
    expect(caption('As thou not.', 'Hast thou not known?')).toBe('As thou not.')
    expect(caption('The great profit came to us.', ['The great prophet came to us.', 'The great profit came to us.']))
      .toBe('The great profit came to us.')
    expect(caption('All these tins. Work together, please.')).toBe('All these tins. Work together, please.')
    expect(caption('We love the Lord, a piece of bread.', 'We love the Lord, a peace that lasts.'))
      .toBe('We love the Lord, a piece of bread.')
  })
})

describe('approved preacher terms on the visible line', () => {
  it('keeps punctuation, proper names and the case of the surrounding speech intact', () => {
    const display = 'Welcome, Pastor I owe to me one.  Turn to “raw means” chapter eight!'
    expect(contextualCaption({
      raw: display.toLowerCase(), display, isFinal: true,
      corrected: 'welcome, Pastor Ayotomiwa.  turn to “Romans” chapter eight!'
    })).toBe('Welcome, Pastor Ayotomiwa.  Turn to “Romans” chapter eight!')
  })

  it('applies a taught name when no punctuation-preserving variant is supplied', () => {
    expect(contextualCaption({ raw: 'raw means chapter 8', corrected: 'Romans chapter 8', isFinal: true }))
      .toBe('Romans chapter 8')
  })

  it.each([
    ['Nahum chapter 1 verse 7', 'Nahum chapter 1 verse 8'],
    ['Verse eight', 'Verse eighteen'],
    ['We talked about love', 'John 3:16'],
    ['That was interesting', 'Next verse'],
    ['Next verse', 'Previous verse'],
    ['The answer was yes', 'The answer was not yes'],
    ['Do not go', 'Do go'],
    ['To the right, now!', 'To Romans!'],
  ])('does not let an unrelated ledger entry replace "%s"', (display, corrected) => {
    expect(contextualCaption({ raw: display.toLowerCase(), corrected, display, isFinal: true })).toBe(display)
  })
})
