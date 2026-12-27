import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/*
 * The operator's keys, as the v6 handoff and the action study set them and
 * the owner kept them (docs/engineering/STUDIO-V6-DECISIONS.md, "Came with
 * the handoff"):
 *   Shift+Enter sends Ready once · ++ / == next live · −− previous live
 *   Space twice clears or restores the words · Space held enlarges Ready
 *   ← → step Ready · ↑ ↓ choose a row · Enter prepares it · / or a letter
 *   types into the search · Esc backs out one step · Ctrl Z undoes · ? keys
 * A tap is a complete short press: a held key, a lost release or the OS
 * auto-repeat can never make the second tap of a pair.
 */
export type Direction = -1 | 1
type Tap = 'next' | 'previous' | 'space'
const WINDOW = 350
const HOLD = 210

interface Commands {
  /** Editor and form keyboard handling belongs to the focused workspace. */
  suspended?: () => boolean
  overlay: boolean
  searching: boolean
  escape: () => void
  shortcuts: () => void
  focusSearch: (initial?: string) => void
  select: () => void
  highlight: (step: Direction) => void
  stepReady: (step: Direction) => void
  stepLive: (step: Direction) => void
  send: () => void
  undo: () => void
  toggleText: () => void
}

function tapFor(key: string): Tap | null {
  if (key === '+' || key === '=') return 'next'
  if (key === '-') return 'previous'
  if (key === ' ') return 'space'
  return null
}

export function useOperatorKeys(commands: Commands) {
  const current = useRef(commands)
  useLayoutEffect(() => { current.current = commands })
  const [holding, setHolding] = useState(false)
  const [armed, setArmed] = useState<Tap | null>(null)

  useEffect(() => {
    let first: { key: Tap; time: number } | null = null
    let down: { key: Tap; code: string; time: number } | null = null
    let holdTimer: number | undefined
    let expire: number | undefined
    function reset() {
      window.clearTimeout(expire)
      window.clearTimeout(holdTimer)
      down = first = null
      setHolding(false)
      setArmed(null)
    }
    const inPicker = () => document.querySelector('[role=menu], [aria-haspopup="listbox"][aria-expanded="true"]')

    function onUp(e: KeyboardEvent) {
      if (!down || (down.code ? e.code !== down.code : tapFor(e.key) !== down.key)) return
      const { key, time } = down
      down = null
      window.clearTimeout(holdTimer)
      setHolding(false)
      const c = current.current
      if (e.isComposing || c.suspended?.() || c.overlay || c.searching || inPicker() || performance.now() - time >= HOLD) {
        reset()
        return
      }
      if (first && first.key === key && performance.now() - first.time <= WINDOW) {
        reset()
        if (key === 'space') c.toggleText()
        else c.stepLive(key === 'next' ? 1 : -1)
        return
      }
      first = { key, time: performance.now() }
      setArmed(key)
      expire = window.setTimeout(reset, WINDOW)
    }

    function onDown(e: KeyboardEvent) {
      const c = current.current
      const target = e.target as HTMLElement
      const typing = target instanceof HTMLElement &&
        (target.isContentEditable || target.matches('input,textarea,select,[role=textbox]'))
      const { key, shiftKey, ctrlKey, metaKey, altKey } = e
      const modified = ctrlKey || metaKey || altKey
      if (c.suspended?.() || e.isComposing || e.defaultPrevented) return reset()
      const popup = inPicker()
      if ((popup || c.overlay) && !typing && (key === ' ' || (key === 'Enter' && shiftKey))) {
        e.preventDefault()
        return reset()
      }
      if (popup) return reset()
      if (key === 'Shift' && (down?.key === 'next' || first?.key === 'next')) return
      const tap = tapFor(key)
      if (tap && !typing && !c.overlay && !c.searching && !modified && (!shiftKey || tap === 'next')) {
        e.preventDefault()
        if (e.repeat || down?.code === e.code) return
        if (down || (first && first.key !== tap)) reset()
        window.clearTimeout(expire)
        down = { key: tap, code: e.code, time: performance.now() }
        holdTimer = window.setTimeout(() => {
          first = null
          setArmed(null)
          if (tap === 'space') setHolding(true)
        }, HOLD)
        return
      }
      const peeking = down?.key === 'space'
      reset()
      if (key === 'Escape') {
        e.preventDefault()
        if (!e.repeat && !peeking) c.escape()
        return
      }
      if (c.overlay) return
      if (typing && !target.closest('[data-search]')) return
      if (typing || c.searching) {
        if (modified) return
        if (key === 'ArrowDown' || key === 'ArrowUp') {
          e.preventDefault()
          c.highlight(key === 'ArrowDown' ? 1 : -1)
        } else if (key === 'Enter') {
          e.preventDefault()
          if (!e.repeat && !shiftKey) c.select()
        }
        if (typing || key === 'Enter' || key.startsWith('Arrow')) return
      }
      if ((ctrlKey || metaKey) && !altKey && !shiftKey && key.toLowerCase() === 'z') {
        e.preventDefault()
        if (!e.repeat && !c.searching) c.undo()
        return
      }
      if (modified) return
      if (key === 'Enter' && shiftKey) {
        e.preventDefault()
        if (!e.repeat) c.send()
      } else if (key === '?') {
        e.preventDefault()
        if (!e.repeat) c.shortcuts()
      } else if (!shiftKey && (key === 'ArrowLeft' || key === 'ArrowRight')) {
        e.preventDefault()
        if (!e.repeat) c.stepReady(key === 'ArrowRight' ? 1 : -1)
      } else if (!shiftKey && (key === 'ArrowDown' || key === 'ArrowUp')) {
        e.preventDefault()
        c.highlight(key === 'ArrowDown' ? 1 : -1)
      } else if (key === 'Enter' && !(target instanceof HTMLButtonElement)) {
        e.preventDefault()
        if (!e.repeat) c.select()
      } else if (key === '/' || (key.length === 1 && !tap && key !== '_')) {
        e.preventDefault()
        c.focusSearch(key === '/' ? '' : key)
      }
    }

    window.addEventListener('keydown', onDown, true)
    window.addEventListener('keyup', onUp, true)
    window.addEventListener('blur', reset)
    document.addEventListener('visibilitychange', reset)
    document.addEventListener('pointerdown', reset, true)
    document.addEventListener('focusin', reset)
    return () => {
      window.removeEventListener('keydown', onDown, true)
      window.removeEventListener('keyup', onUp, true)
      window.removeEventListener('blur', reset)
      document.removeEventListener('visibilitychange', reset)
      document.removeEventListener('pointerdown', reset, true)
      document.removeEventListener('focusin', reset)
      window.clearTimeout(expire)
      window.clearTimeout(holdTimer)
    }
  }, [])
  return { holding, armed }
}
