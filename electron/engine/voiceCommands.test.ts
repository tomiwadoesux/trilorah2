import { describe, it, expect, beforeEach } from 'vitest'
import { VoiceCommandEngine, type VoiceCommandCallbacks, type DisplayedRef } from './voiceCommands'
import type { VoiceCommandEvent } from '../../shared/types'
import { DEFAULT_COMMANDS } from './commandConfig'
import { findCommandPhrase } from '../../shared/voiceCommandText'
import { ReadAlong, type FollowStep } from '../../src/lib/readAlong'

let now = 1_000_000
let displayed: DisplayedRef | null
let versions: string[]
let events: VoiceCommandEvent[]
let switched: string[]
let corrections: number[]
let chapterCorrections: number[]
let dismissed: number
let held: number
let navigated: Array<'next' | 'previous'>
let prayerStates: boolean[]

function makeEngine({ live = false, onStep, ...opts }: {
  live?: boolean
  onStep?: VoiceCommandCallbacks['onNavigate']
  isSuppressed?: (u: string) => boolean
} = {}) {
  const cb: VoiceCommandCallbacks = {
    getDisplayedRef: () => displayed,
    hasLiveReading: () => live,
    getAvailableVersions: () => versions,
    onVersionSwitch: (v) => switched.push(v),
    onVerseCorrection: (v) => corrections.push(v),
    onChapterCorrection: (c) => chapterCorrections.push(c),
    onDismiss: () => dismissed++,
    onHold: () => held++,
    onNavigate: (d) => { navigated.push(d); onStep?.(d) },
    onPrayerChange: (p) => prayerStates.push(p),
    onCommand: (e) => events.push(e)
  }
  return new VoiceCommandEngine(cb, { now: () => now, ...opts })
}

beforeEach(() => {
  now = 1_000_000
  displayed = { book: 'Matthew', chapter: 6, verse: 24, displayedAt: now - 5000 }
  versions = ['KJV', 'BBE']
  events = []
  switched = []
  corrections = []
  chapterCorrections = []
  dismissed = 0
  held = 0
  navigated = []
  prayerStates = []
})

describe('VoiceCommandEngine — translation switching', () => {
  it('"in the king james version" switches to KJV', () => {
    const engine = makeEngine()
    expect(engine.process('let us read that in the king james version')).toBe(true)
    expect(switched).toEqual(['KJV'])
  })

  it('"the berean standard bible" switches to the bundled BSB', () => {
    versions = ['KJV', 'BSB', 'WEB']
    const engine = makeEngine()
    expect(engine.process('let us read it from the berean standard bible')).toBe(true)
    expect(switched).toEqual(['BSB'])
  })

  it('reports but does not switch to an uninstalled version', () => {
    const engine = makeEngine()
    expect(engine.process('read it in the new living translation')).toBe(false)
    expect(switched).toEqual([])
    expect(events.some((e) => e.kind === 'version-switch' && String(e.value).includes('not installed'))).toBe(true)
  })

  it('ignores version phrases when nothing is displayed', () => {
    displayed = null
    const engine = makeEngine()
    expect(engine.process('the king james version was published in 1611')).toBe(false)
    expect(switched).toEqual([])
  })
})

describe('VoiceCommandEngine — corrections', () => {
  it('"I said verse thirty four" corrects the verse', () => {
    const engine = makeEngine()
    expect(engine.process('no no i said verse thirty four')).toBe(true)
    expect(corrections).toEqual([34])
  })

  it('"not twenty four, thirty four" corrects the verse', () => {
    const engine = makeEngine()
    expect(engine.process('not verse twenty four verse thirty four')).toBe(true)
    expect(corrections).toEqual([34])
  })

  it('"I said chapter seven" corrects the chapter', () => {
    const engine = makeEngine()
    expect(engine.process('i said chapter seven')).toBe(true)
    expect(chapterCorrections).toEqual([7])
  })

  it('ignores "I said" matching the already-displayed verse', () => {
    const engine = makeEngine()
    expect(engine.process('i said verse twenty four')).toBe(false)
    expect(corrections).toEqual([])
  })

  it('dedupes repeated corrections inside the window', () => {
    const engine = makeEngine()
    engine.process('i said verse thirty four')
    engine.process('i said verse thirty four')
    expect(corrections).toEqual([34])
    now += 4000
    engine.process('i said verse thirty four')
    expect(corrections).toEqual([34, 34])
  })
})

describe('VoiceCommandEngine — prayer + display', () => {
  it('enters prayer on "let us pray" and exits on "amen"', () => {
    const engine = makeEngine()
    expect(engine.process('let us pray father we thank you')).toBe(true)
    expect(engine.isInPrayer()).toBe(true)
    expect(prayerStates).toEqual([true])
    expect(engine.process('in jesus name amen')).toBe(true)
    expect(engine.isInPrayer()).toBe(false)
    expect(prayerStates).toEqual([true, false])
  })

  it('"amen" outside prayer mode is not a command', () => {
    const engine = makeEngine()
    expect(engine.process('and all the church said amen')).toBe(false)
  })

  it('"take that down" dismisses, "leave it up" holds', () => {
    const engine = makeEngine()
    expect(engine.process('you can take that down now')).toBe(true)
    expect(dismissed).toBe(1)
    now += 4000
    expect(engine.process('leave it up there for a moment')).toBe(true)
    expect(held).toBe(1)
  })
})

describe('VoiceCommandEngine — navigation', () => {
  it('accepts each built-in navigation request as a complete sentence', () => {
    for (const [direction, phrases] of [['next', DEFAULT_COMMANDS.navNext], ['previous', DEFAULT_COMMANDS.navPrevious]] as const) {
      for (const phrase of phrases) {
        expect(makeEngine().process(phrase), phrase).toBe(true)
        expect(navigated.at(-1)).toBe(direction)
      }
    }
  })

  it('recognises direct requests addressed to the operator', () => {
    const engine = makeEngine({ live: true })
    for (const phrase of [
      'Media team, please give me the next verse.',
      'Could you put up the previous verse for us?',
      'Amen. Let’s read on.',
      'Go back one verse, please.',
      'Can we move to the next verse?',
      'Please show us the verse before that.'
    ]) expect(engine.process(phrase), phrase).toBe(true)
    expect(navigated).toEqual(['next', 'previous', 'next', 'previous', 'next', 'previous'])
  })

  it('accepts a standalone next or previous only as a final with a live scripture reading', () => {
    const preview = makeEngine()
    const manual = makeEngine({ live: true })
    for (const phrase of ['Next.', 'Previous, please.']) {
      displayed = { book: 'John', chapter: 3, verse: 15, displayedAt: now }
      expect(preview.process(phrase)).toBe(false)
      displayed = null
      expect(manual.process(phrase, false)).toBe(false)
      expect(manual.process(phrase)).toBe(true)
    }
    expect(manual.process('Next, next!')).toBe(true)
    expect(events.map(e => e.phrase)).toEqual(['next', 'previous', 'next'])
    expect(navigated).toEqual(['next', 'previous', 'next'])
  })

  it('listens for another hold immediately after a step and ignores discussion of those actions', () => {
    displayed = null
    const engine = makeEngine({ live: true })
    expect(engine.process('Leave it up there for a moment.')).toBe(true)
    expect(engine.process('Next verse')).toBe(true)
    expect(engine.process('Hold it there, please.')).toBe(true)
    expect(held).toBe(2)
    now += 4_000
    for (const phrase of ['We should keep it up', 'Hold that thought', 'Don’t leave it up', 'She told him to take it off']) {
      expect(engine.process(phrase), phrase).toBe(false)
    }
    expect([held, dismissed]).toEqual([2, 0])
  })

  it('does not mistake commentary, negation or a presentation instruction for a verse request', () => {
    const engine = makeEngine({ live: true })
    for (const phrase of [
      'Next week we will start a new series', 'The next one is a blessing',
      'What is the next thing God says?', 'What does the next chapter say?',
      'Look at what the next verse says', 'The previous verse David wrote',
      'Before you go to the next verse', 'In the verse before that we read',
      'When we read on we will see why', 'Next slide please', 'Previous slide',
      'Go back', 'Don’t go back', 'Do not go back a verse', 'Don’t go to the next verse',
      'Don’t clear the screen', 'Hold that thought', 'Next verse previous verse'
    ]) {
      expect(engine.process(phrase, false), phrase).toBe(false)
      expect(engine.process(phrase), phrase).toBe(false)
    }
    expect(events).toEqual([])
  })

  it('leaves Poju Oyemade’s Genesis 25:29–30 commentary alone as the draft grows', () => {
    const engine = makeEngine({ live: true })
    expect(engine.process('And the next verse,', false)).toBe(false)
    expect(engine.process('And the next verse tells us,', false)).toBe(false)
    expect(engine.process('And the next verse tells us, Esau said to me,')).toBe(false)
    expect(events).toEqual([])
  })

  it('takes one step per burst relative to a manually displayed range even after a long pause', () => {
    displayed = null
    const wall = new ReadAlong()
    wall.load({ book: 'John', chapter: 3, page: 0, pages: [{ first: 15, last: 17 }],
      verses: [15, 16, 17].map(verse => ({ verse, text: 'verse ' + verse })) })
    const steps: (FollowStep | null)[] = []
    const engine = makeEngine({ live: true, onStep: direction => steps.push(wall.nav(direction)) })
    expect(engine.process('Please stay on this verse')).toBe(true)
    now += 120_000
    expect(held).toBe(1)
    for (const direction of ['next', 'previous']) {
      const request = direction + ' verse'
      expect(engine.process(request + ', ' + request, false)).toBe(true)
      now += 4_000
      expect(engine.process(request)).toBe(true)
      now += 300
      expect(engine.process(direction + ', please')).toBe(true)
      now += 2_800
      expect(engine.process(request)).toBe(true)
    }
    expect(navigated).toEqual(['next', 'previous'])
    expect(steps).toEqual([{ kind: 'verse', verse: 16 }, { kind: 'verse', verse: 15 }])
    now += 3_100
    expect(engine.process('Go back one verse')).toBe(true)
    expect(steps.at(-1)).toEqual({ kind: 'verse', verse: 14 })
  })

  it('absorbs a late final shortened to a single word and forgets the burst on reset', () => {
    const engine = makeEngine({ live: true })
    engine.process('next verse', false)
    now += 4_200
    engine.process('Next')
    engine.process('Next verse')
    expect(navigated).toEqual(['next'])
    engine.resetUtterance()
    engine.process('Next verse')
    expect(navigated).toEqual(['next', 'next'])
  })

  it('lets a fresh reference or hold after the fast command reach its handler', () => {
    const engine = makeEngine({ live: true })
    engine.process('Next verse', false)
    expect(engine.process('Next verse. Hold it there.')).toBe(true)
    expect(held).toBe(1)
    engine.process('Previous verse', false)
    expect(engine.process('Previous verse. Now turn to Mark chapter five verse twenty five.')).toBe(false)
    expect(navigated).toEqual(['next', 'previous'])
  })

  it('fires navigate-next on the safe multi-word phrases', () => {
    const engine = makeEngine()
    expect(engine.process('now the next verse')).toBe(true)
    expect(navigated).toEqual(['next'])
    expect(events.map((e) => e.kind)).toEqual(['navigate-next'])
    now += 4000
    expect(engine.process('go to the next verse')).toBe(true)
    now += 4000
    expect(engine.process('and the verse after that')).toBe(true)
    expect(navigated).toEqual(['next', 'next', 'next'])
  })

  it('fires navigate-previous on the safe multi-word phrases', () => {
    const engine = makeEngine()
    expect(engine.process('the previous verse please')).toBe(true)
    now += 4000
    expect(engine.process('go back a verse')).toBe(true)
    now += 4000
    expect(engine.process('look at the verse before that')).toBe(true)
    expect(navigated).toEqual(['previous', 'previous', 'previous'])
    expect(events.every((e) => e.kind === 'navigate-previous')).toBe(true)
  })

  it('does NOT fire on ordinary preaching containing "next" / "back"', () => {
    const engine = makeEngine()
    expect(engine.process('and then the next thing paul says is')).toBe(false)
    expect(engine.process('we have to go back to the beginning')).toBe(false)
    expect(engine.process('continue in prayer and keep going')).toBe(false)
    expect(navigated).toEqual([])
    expect(events).toEqual([])
  })

  it('moves once across many partials and a late final, then allows a reversal', () => {
    const engine = makeEngine()
    for (let i = 0; i < 5; i++) {
      expect(engine.process('next verse', false)).toBe(true)
      now += 900
    }
    expect(engine.process('Next verse, please.', true)).toBe(true)
    expect(navigated).toEqual(['next'])
    engine.process('previous verse', false)
    engine.process('previous verse')
    engine.process('next verse')
    expect(navigated).toEqual(['next', 'previous', 'next'])
  })

  it('does not navigate from a description or an unfinished question', () => {
    const engine = makeEngine()
    engine.process('the next verse', false)
    engine.process('the next verse tells us to pray')
    engine.process('the previous verse says the same thing')
    engine.process('we read on Sunday')
    engine.process('what is the next', false)
    expect(navigated).toEqual([])
  })

  it('consumes repeated actions without sending the command to another handler', () => {
    const engine = makeEngine()
    for (const phrase of ['leave it up', 'take that down', 'in the king james version', 'i said verse two', 'i said chapter seven']) {
      engine.process(phrase, false)
      expect(engine.process(phrase)).toBe(true)
      expect(engine.process(phrase)).toBe(true)
    }
    expect([held, dismissed, switched.length, corrections.length, chapterCorrections.length]).toEqual([1, 1, 1, 1, 1])
  })

  it('dedupes repeated navigation inside the window', () => {
    const engine = makeEngine()
    engine.process('next verse')
    engine.process('next verse')
    expect(navigated).toEqual(['next'])
    now += 4000
    engine.process('next verse')
    expect(navigated).toEqual(['next', 'next'])
  })

  it('ignores navigation when nothing is displayed', () => {
    displayed = null
    const engine = makeEngine()
    expect(engine.process('next verse')).toBe(false)
    expect(navigated).toEqual([])
  })

  it('"hold that" holds the display', () => {
    const engine = makeEngine()
    expect(engine.process('hold that for a second')).toBe(true)
    expect(held).toBe(1)
  })
})

describe('VoiceCommandEngine — suppression', () => {
  it('skips matching entirely when isSuppressed returns true', () => {
    const engine = makeEngine({
      isSuppressed: (u) => u.toLowerCase().includes('take that down')
    })
    expect(engine.process('you can take that down now')).toBe(false)
    expect(dismissed).toBe(0)
    expect(events).toEqual([])
    expect(engine.process('next verse')).toBe(true)
    expect(navigated).toEqual(['next'])
  })
})

describe('VoiceCommandEngine — accepted phrase for transcript pills', () => {
  it('emits only the translation instruction, keeping the surrounding speech', () => {
    const engine = makeEngine()
    const text = 'Let us read this in the King James Version, please.'
    engine.process(text)
    expect(events[0]).toMatchObject({ kind: 'version-switch', phrase: 'King James Version', value: 'KJV' })
    const range = findCommandPhrase(text, events[0].phrase!)!
    expect(text.slice(0, range.start)).toBe('Let us read this in the ')
    expect(text.slice(range.end)).toBe(', please.')
  })

  it('marks the complete correction, including the spoken number', () => {
    const engine = makeEngine()
    const text = 'No, I said verse thirty-four, please read that.'
    engine.process(text)
    const range = findCommandPhrase(text, events[0].phrase!)!
    expect(text.slice(range.start, range.end)).toBe('I said verse thirty-four')
    now += 4000
    engine.process('Now I said chapter seven, let us read.')
    expect(events[1]).toMatchObject({ kind: 'correction-chapter', phrase: 'i said chapter seven', value: 7 })
  })

  it('uses the active preacher phrase instead of a second UI command parser', () => {
    const cb: VoiceCommandCallbacks = {
      getDisplayedRef: () => displayed, getAvailableVersions: () => versions,
      onVersionSwitch: () => {}, onVerseCorrection: () => {}, onChapterCorrection: () => {},
      onDismiss: () => {}, onHold: () => {}, onNavigate: () => {}, onPrayerChange: () => {},
      onCommand: (event) => events.push(event)
    }
    const engine = new VoiceCommandEngine(cb, { now: () => now,
      config: { ...DEFAULT_COMMANDS, navNext: [...DEFAULT_COMMANDS.navNext, 'carry us forward'] } })
    engine.process('Please carry us forward, church.')
    expect(events[0]).toMatchObject({ kind: 'navigate-next', phrase: 'carry us forward' })
  })

  it('identifies the prayer and hold phrases without swallowing surrounding words', () => {
    const engine = makeEngine()
    engine.process('Now let us pray together.')
    expect(events[0]).toMatchObject({ kind: 'prayer-start', phrase: 'let us pray' })
    engine.process('In Jesus name, amen.')
    expect(events[1]).toMatchObject({ kind: 'prayer-end', phrase: 'amen' })
    engine.process('Please leave that up for a moment.')
    expect(events[2]).toMatchObject({ kind: 'display-hold', phrase: 'leave that up' })
  })
})
