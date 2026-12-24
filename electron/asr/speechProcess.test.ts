import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startSpeechProcess } from './speechProcess'
import type { StreamingId } from '../../shared/speechModels'

const fork = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ app: {}, utilityProcess: { fork } }))

function setup(id: StreamingId = 'moonshine-small') {
  const frames: Buffer[] = []
  const child = Object.assign(new EventEmitter(), {
    kill: vi.fn(),
    postMessage: (message: { kind: string; pcm: Uint8Array }) => {
      if (message.kind === 'audio') frames.push(Buffer.from(message.pcm))
    },
  })
  fork.mockReturnValueOnce(child)
  const session = { error: vi.fn(), behind: vi.fn() }
  const worker = startSpeechProcess({ id, directory: '', runtime: '', terms: [], language: 'en' }, session)
  child.emit('spawn')
  child.emit('message', { kind: 'ready' })
  let ack = 0
  return { ...worker, frames, child, session,
    consume: () => child.emit('message', { kind: 'consumed', bytes: frames[ack++].length }) }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('live speech backpressure', () => {
  it('sends immediately, combines waiting frames in order and returns to normal after a slow read', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(5000)
    const { send, frames, consume, stop, catchingUp } = setup()
    const inputs = Array.from({ length: 20 }, (_, i) => Buffer.alloc(8192, i))
    send(inputs[0])
    expect(catchingUp()).toBe(false)
    expect(frames).toEqual([inputs[0]])
    for (const pcm of inputs.slice(1)) send(pcm)
    expect(catchingUp()).toBe(true)
    expect(frames).toHaveLength(1)
    consume()
    expect(frames[1].length).toBe(128_000)
    consume()
    expect(Buffer.concat(frames).equals(Buffer.concat(inputs))).toBe(true)
    consume()
    send(Buffer.alloc(640))
    expect(catchingUp()).toBe(true)
    clock.mockReturnValue(7500)
    expect(catchingUp()).toBe(false)
    expect(frames.at(-1)?.length).toBe(640)
    stop()
  })

  it('counts pending and in-flight samples together and reports overload only once', () => {
    const { send, frames, consume, session, child } = setup()
    send(Buffer.alloc(32_000))
    send(Buffer.alloc(7 * 32_000))
    expect(session.behind).not.toHaveBeenCalled()
    send(Buffer.alloc(2))
    consume()
    send(Buffer.alloc(8192))
    expect(frames).toHaveLength(1)
    expect(session.behind).toHaveBeenCalledOnce()
    expect(session.error).toHaveBeenCalledOnce()
    expect(child.kill).toHaveBeenCalledOnce()
  })

  it('keeps input stable across buffer reuse and ignores late acknowledgements after stop', () => {
    const { send, consume, stop, frames } = setup()
    const pcm = Buffer.alloc(640, 1)
    send(pcm)
    send(pcm.fill(2))
    pcm.fill(3)
    consume()
    expect(frames[1][0]).toBe(2)
    send(pcm)
    stop()
    consume()
    expect(frames).toHaveLength(2)
  })

  it('keeps Nemotron on its own frame cadence', () => {
    const { send, frames, stop } = setup('nemotron')
    send(Buffer.alloc(640))
    send(Buffer.alloc(640))
    expect(frames).toHaveLength(2)
    stop()
  })
})
