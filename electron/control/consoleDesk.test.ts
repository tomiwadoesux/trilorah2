import { describe, expect, it } from 'vitest'
import { deskRequest } from './consoleDesk'

const verse = { name: 'John 3:15', reference: 'John 3:15–16', version: 'WEB', text: 'Test' }
const desk = { revision: 'shown', live: verse, ready: { ...verse, version: 'ASV' } }

describe('desktop console commands', () => {
  it('sends only the reviewed preview through the desktop Go live path', () => {
    expect(deskRequest({ kind: 'live.take' }, desk, 'shown')).toEqual({ command: 'live', args: { consoleRevision: 'shown' } })
    expect(() => deskRequest({ kind: 'live.take' }, desk, 'old')).toThrow(/changed/)
    expect(() => deskRequest({ kind: 'live.take' }, undefined, 'shown')).toThrow(/changed/)
    expect(() => deskRequest({ kind: 'live.take' }, { ...desk, ready: null }, 'shown')).toThrow(/Nothing/)
  })
  it('lets the desk choose the version for a new reference and steps in the reading’s own version', () => {
    const typed = deskRequest({ kind: 'scripture.stage', reference: 'Mark 1:1' }, desk, 'shown')
    expect(typed?.args).toEqual({ consoleRevision: 'shown', reference: 'Mark 1:1', live: false })
    expect(deskRequest({ kind: 'live.next' }, desk, 'shown')?.args).toEqual({ consoleRevision: 'shown', reference: 'John 3:17', version: 'ASV' })
    expect(deskRequest({ kind: 'live.previous' }, { ...desk, ready: null }, 'shown')?.args).toEqual({ consoleRevision: 'shown', reference: 'John 3:14', version: 'WEB' })
  })
  it('leaves external commands and microphone control on the dispatcher', () => {
    expect(deskRequest({ kind: 'live.next' }, undefined, undefined)).toBeNull()
    expect(deskRequest({ kind: 'listen.stop' }, desk, 'shown')).toBeNull()
  })
})

describe('Silver Remote review boundary', () => {
  it('stages the edition shown on the selected speech match without taking it live', () => {
    const match = { kind: 'scripture.stage', reference: 'Genesis 37:28', version: 'ASV' } as const
    expect(deskRequest(match, desk, 'shown')).toEqual({
      command: 'verse', args: { consoleRevision: 'shown', reference: match.reference, version: 'ASV', live: false },
    })
    expect(() => deskRequest(match, desk, 'earlier')).toThrow(/changed/)
  })
  it('restores only an available previous desk output at the reviewed revision', () => {
    const command = { kind: 'live.restore' } as const
    expect(deskRequest(command, { ...desk, canUndo: true }, 'shown')).toEqual({
      command: 'console-restore', args: { consoleRevision: 'shown' },
    })
    expect(() => deskRequest(command, { ...desk, canUndo: false }, 'shown')).toThrow(/No previous/)
    expect(() => deskRequest(command, { ...desk, canUndo: true }, 'old')).toThrow(/changed/)
    expect(deskRequest(command, undefined, undefined)).toBeNull()
  })
})
