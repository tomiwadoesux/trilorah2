import { sameSlide, type Reading } from './readings'

export type Output = 'live' | 'clear' | 'black'
type Send = { kind: 'send' | 'step' | 'undo'; item: Reading }
type Action = Send | { kind: 'prepare'; item: Reading | null } |
  { kind: 'display'; mode: Output } | { kind: 'connection' | 'fault' | 'dismiss' }

export interface Transport {
  live: Reading
  ready: Reading | null
  mode: Output
  linked: boolean
  fault: boolean
  failed: Send | null
  back: Reading[]
  history: Reading[]
}

export function start(live: Reading, ready: Reading | null, previous: Reading): Transport {
  return { live, ready, linked: true, mode: 'live', fault: false, failed: null,
    back: [previous], history: [live, previous] }
}

// The rehearsal acknowledges locally. Only a successful output command can
// change the live reading, consume a prepared slide, or move the undo stack.
export function transport(state: Transport, action: Action): Transport {
  switch (action.kind) {
    case 'prepare':
      return { ...state, ready: action.item, failed: null }
    case 'connection':
      return { ...state, linked: !state.linked, failed: null,
        ready: !state.linked && state.mode === 'live' && sameSlide(state.ready, state.live) ? null : state.ready }
    case 'fault':
      return { ...state, fault: !state.fault }
    case 'dismiss':
      return { ...state, failed: null }
    case 'display':
      if (!state.linked) return state
      return { ...state, mode: action.mode, failed: null,
        ready: action.mode === 'live' && sameSlide(state.ready, state.live) ? null : state.ready }
  }

  if (!state.linked) return state
  const { item, kind } = action
  if (kind === 'send' && !sameSlide(item, state.ready)) return state
  if (kind === 'undo' && !sameSlide(item, state.back.at(-1) ?? null)) return state
  if (state.fault) return { ...state, failed: action, fault: false }
  const back = kind === 'undo' ? state.back.slice(0, -1) :
    sameSlide(state.live, item) ? state.back : [...state.back.slice(-59), state.live]
  return {
    ...state, live: item, mode: 'live', failed: null, back,
    ready: sameSlide(item, state.ready) ? null : state.ready,
    history: [item, ...state.history.slice(0, 79)],
  }
}

