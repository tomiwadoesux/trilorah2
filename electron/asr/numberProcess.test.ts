import { EventEmitter } from 'node:events'
import { expect, it, vi } from 'vitest'
import { startNumberProcess } from './numberProcess'

const fork = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ utilityProcess: { fork } }))

function start() {
  const child = Object.assign(new EventEmitter(), { kill: vi.fn(), postMessage: vi.fn() })
  fork.mockReturnValueOnce(child)
  const onCue = vi.fn()
  const onBook = vi.fn()
  const worker = startNumberProcess('runtime', onCue, onBook)
  child.emit('spawn')
  const ack = (bytes: number) => child.emit('message', { kind: 'read', bytes, cue: { verse: 29, evidence: 'repeat' } })
  return { child, worker, onCue, ack, onBook }
}

it('preserves opening audio, ignores stale messages and drops replies after stop', () => {
  const { child, worker, onCue, ack } = start()
  const frame = Buffer.alloc(8192, 1)
  worker.send(frame)
  frame.fill(2)
  for (let j = 0; j < 5; j++) worker.send(frame)
  expect(child.postMessage).toHaveBeenCalledTimes(1)
  child.emit('message', { kind: 'ready' })
  expect(child.postMessage).toHaveBeenCalledTimes(7)
  expect(child.postMessage.mock.calls[1][0].pcm[0]).toBe(1)
  ack(8192)
  expect(onCue).not.toHaveBeenCalled()
  ack(6 * 8192)
  expect(onCue).toHaveBeenCalledOnce()
  worker.stop()
  worker.send(frame)
  ack(6 * 8192)
  expect(onCue).toHaveBeenCalledOnce()
  expect(child.kill).toHaveBeenCalledOnce()
})

it('stops an overloaded helper independently', () => {
  const { worker, child, ack, onCue } = start()
  child.emit('message', { kind: 'ready' })
  worker.send(Buffer.alloc(160002))
  ack(160002)
  expect(child.kill).toHaveBeenCalledOnce()
  expect(onCue).not.toHaveBeenCalled()
})


it('applies the audio freshness guard to both chapter hints and full references', () => {
  const { worker, child, onBook } = start()
  const chapterCue = { book: 'Mark', chapter: 5 }
  const bookCue = { ...chapterCue, verse: 25, endVerse: 34 }
  const reply = (bytes: number) => child.emit('message', { kind: 'read', bytes, chapterCue, bookCue })
  child.emit('message', { kind: 'ready' })
  worker.send(Buffer.alloc(40960))
  reply(8192)
  expect(onBook).not.toHaveBeenCalled()
  reply(40960)
  expect(onBook.mock.calls).toEqual([[chapterCue], [bookCue]])
  worker.stop()
  reply(40960)
  expect(onBook).toHaveBeenCalledTimes(2)
})
