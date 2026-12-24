import { expect, it } from 'vitest'
import { TranscriptUpdates } from './transcriptUpdates'

it('revises one draft and delivers exactly one commit of the corrected words', () => {
  const stream = new TranscriptUpdates()
  const drafts = [...Array(6).fill('will know that his words'), ...Array(4).fill('will know that his word')]
  expect(drafts.filter(text => stream.accept(text, false))).toEqual(['will know that his words', 'will know that his word'])
  expect(stream.accept(drafts[9], true, 5)).toBe(true)
  expect(stream.accept(drafts[9], true, 5)).toBe(false)
  expect(stream.accept(drafts[9], true, 8)).toBe(true)
})

it('keeps repetitions in new utterances and new listening sessions', () => {
  const stream = new TranscriptUpdates()
  expect(stream.accept('Amen', true, undefined, 0)).toBe(true)
  expect(stream.accept('Amen', true, undefined, 25)).toBe(false)
  expect(stream.accept('Amen', true, undefined, 400)).toBe(true)
  expect(stream.accept('Amen', false, undefined, 450)).toBe(true)
  expect(stream.accept('Amen', true, undefined, 470)).toBe(true)
  stream.reset()
  expect(stream.accept('Amen', true, undefined, 480)).toBe(true)
})
