import { memo, useLayoutEffect, useRef, type Dispatch } from 'react'
import {
  ActionMenu, ArrowIcon, ArrowLeftIcon, Button, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon,
  CloseIcon, ExpandIcon, EyeIcon, EyeOffIcon, PlayIcon, PresentationIcon, UndoIcon,
} from '../../../ui'
import { Panel } from '../parts'
import { SlideCanvas, type SlideTheme } from '../slide'
import { NO_BACKGROUND } from '../../../lib/backgroundDrop'
import type { Direction, Reading } from './readings'
import type { Output, Transport, transport } from './transport'

const theme: SlideTheme = {
  backgroundId: NO_BACKGROUND, dimness: 17, blur: 0, shadow: 50, font: 'serif',
  size: 1.25, weight: 400, verseSize: -1, refGap: 1.35, layout: 'center',
  safeMargin: 7, textWidth: 84, textCase: 'none',
}

// Lay out every monitor at the same resolution before scaling it. Browser
// font rounding at thumbnail sizes must not change where a line breaks.
const Picture = memo(function Picture({ item, mode = 'live' }: { item: Reading; mode?: Output }) {
  const frame = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = frame.current!
    const scale = () => node.style.setProperty('--scale', String(node.clientWidth / 1280))
    scale()
    const observer = new ResizeObserver(([entry]) =>
      node.style.setProperty('--scale', String(entry.contentRect.width / 1280)))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return <div className="ad-picture" ref={frame}>
    <div className="ad-surface">
      <SlideCanvas theme={theme} slide={item.slide} screen={mode} seated />
    </div>
  </div>
})

function PageCount({ item }: { item: Reading }) {
  return item.pages.length > 1 ?
    <span className="ad-page" title={item.range}>Slide {item.slide.index} of {item.pages.length}</span> : null
}

interface Props {
  state: Transport
  dispatch: Dispatch<Parameters<typeof transport>[1]>
  stepLive: (n: Direction) => void
  stepReady: (n: Direction) => void
  undo: () => void
  send: () => void
  toggleText: () => void
  preview: boolean
  togglePeek: () => void
  unstage: () => void
  armed: string | null
  canStep: (which: 'live' | 'ready', n: Direction) => boolean
}

export function Stage({ state, dispatch, stepLive, stepReady, undo, send, toggleText, togglePeek,
  preview, unstage, armed, canStep }: Props) {
  const { live, ready, mode, linked, failed, back } = state
  const visible = mode === 'live'
  const status = !linked ? 'Offline' : mode === 'clear' ? 'Cleared' : mode === 'black' ? 'Black' : 'Live'
  return <Panel bare className="ad-card ad-monitor" bodyClass="ad-stage">
    <div className="ad-transport" role="group" aria-label="Live controls">
      <div className="ad-air" aria-live="polite">
        <b className={linked && visible ? 'ad-live' : 'ad-muted'}><i />{status}</b>
        <span data-live={live.title} data-version={live.version} data-mode={mode} title={live.range}>{live.title}</span>
      </div>
      <div className="ad-steps">
        <button title="Previous live slide (− −)" aria-label="Previous live slide" data-armed={armed === 'previous'}
          disabled={!linked || !canStep('live', -1)} onClick={() => stepLive(-1)}>
          <ChevronLeftIcon size={14} /><span>Prev</span><kbd>−−</kbd>
        </button>
        <button title="Next live slide (+ + or = =)" aria-label="Next live slide" data-armed={armed === 'next'}
          disabled={!linked || !canStep('live', 1)} onClick={() => stepLive(1)}>
          <span>Next</span><kbd>++</kbd><ChevronRightIcon size={14} />
        </button>
      </div>
      <button className="ad-undo ad-quiet" onClick={undo} disabled={!linked || !back.length}
        aria-label="Undo live change" title="Undo live change (Ctrl Z or ⌘ Z)">
        <UndoIcon size={17} /><span>Undo</span>
      </button>
      <div className="ad-clear" data-armed={armed === 'space'}>
        <Button className="ad-control" label={visible ? 'Clear text' : 'Restore'} tone="ash" disabled={!linked}
          icon={visible ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
          title="Double-tap Space to clear or restore text" onClick={toggleText} />
        <ActionMenu guideId="output" trigger={<button aria-label="Output options" title="Main screen options"><ChevronDownIcon size={12} /></button>}
          groups={[{ items: [
            ...(linked ? [{ id: 'black', label: 'Black screen', icon: <EyeOffIcon /> }] : []),
            { id: 'connection', label: linked ? 'Disconnect main screen' : 'Reconnect main screen', icon: <PresentationIcon /> },
          ] }]} onSelect={({ id }) => dispatch(id === 'black' ? { kind: 'display', mode: 'black' } : { kind: 'connection' })} />
      </div>
    </div>
    <div className="ad-wall">
      <Picture item={live} mode={mode} />
      <PageCount item={live} />
      {(!linked || failed) && <div className="ad-alert" role="alert">
        <span>{!linked ? 'Main screen disconnected. Last output shown.' : 'Send failed. Live is unchanged.'}</span>
        <Button label={!linked ? 'Reconnect' : 'Retry'} tone="ash" className="ad-control"
          onClick={() => dispatch(failed ?? { kind: 'connection' })} />
        {failed && <button className="ad-quiet" aria-label="Dismiss" onClick={() => dispatch({ kind: 'dismiss' })}><CloseIcon /></button>}
      </div>}
      {preview && ready && <div className="ad-peek" onClick={togglePeek}>
        <div className="ad-peek-title"><b className="ad-mint">Ready</b><strong>{ready.title}</strong>
          <span>{ready.version}</span><button aria-label="Close preview"><CloseIcon size={16} /></button>
        </div>
        <div className="ad-peek-image"><Picture item={ready} /></div>
      </div>}
    </div>
    <div className="ad-ready" role="group" aria-label="Ready controls">
      {ready ? <>
        <button className="ad-thumb" title="Hold Space to preview" aria-label="Enlarge preview"
          aria-pressed={preview} onClick={togglePeek}>
          <Picture item={ready} /><span><ExpandIcon size={18} /></span>
        </button>
        <button className="ad-cue" onClick={togglePeek} title={ready.range + ' • Hold Space to preview'}>
          <small><b className="ad-mint">Ready</b>{ready.version && <span>{ready.version}</span>}<PageCount item={ready} /></small>
          <strong data-ready={ready.title} data-version={ready.version} data-range={ready.range} aria-live="polite">{ready.title}</strong>
        </button>
        <button className="ad-quiet ad-unstage" title="Remove from Ready (Esc)" aria-label="Remove from Ready" onClick={unstage}><CloseIcon size={17} /></button>
      </> : <div className="ad-idle"><b>Ready</b><span>Pick a verse or press →</span></div>}
      <div className="ad-cue-buttons">
        <Button label="" title="Previous in Ready (←)" className="ad-control ad-nav" tone="ash"
          disabled={!canStep('ready', -1)} onClick={() => stepReady(-1)} icon={<ArrowLeftIcon size={19} />} />
        <Button label="" title="Next in Ready (→)" className="ad-control ad-nav" tone="ash"
          disabled={!canStep('ready', 1)} onClick={() => stepReady(1)} icon={<ArrowIcon size={19} />} />
        <div className="ad-send">
          <Button label="Go live" title="Send Ready once (Shift Enter)" tone="go" className="ad-control"
            disabled={!linked || !ready} onClick={send} icon={<PlayIcon size={18} />} />
          <kbd>⇧ ↵</kbd>
        </div>
      </div>
    </div>
  </Panel>
}

