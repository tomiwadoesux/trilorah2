import { useEffect, useState } from 'react'
import { ActionMenu, ChevronDownIcon, ExpandIcon, MinimizeIcon, ResetIcon, WarningIcon } from '../../../ui'
import mark from '../../../../web/public/brand/logo/trilorah-hero-light.svg'
import type { Reading } from './readings'

function Clock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const [time, suffix] = now.toLocaleTimeString('en-US', { hour12: true }).split(' ')
  return <time>{time} <small>{suffix}</small></time>
}

interface Props {
  order: Reading[]
  fault: boolean
  prepare: (item: Reading) => void
  reset: (preset: string) => void
  toggleFault: () => void
  simulate: (hidden?: boolean) => void
  shortcuts: () => void
}

export function Header({ order, fault, prepare, reset, toggleFault, simulate, shortcuts }: Props) {
  const [full, setFull] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const update = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  return <header className="ad-header">
    <div className="ad-brand"><img src={mark} alt="" />Trilorah</div>
    <ActionMenu guideId="service" className="ad-service" trigger={<button className="ad-quiet">Sunday service<ChevronDownIcon size={12} /></button>}
      groups={[{ items: order.map((item, i) => ({ id: String(i), label: item.range })) }]}
      onSelect={({ id }) => prepare(order[Number(id)])} />
    <ActionMenu guideId="rehearse" trigger={<button className="ad-rehearse">{fault ? 'Test failure armed' : 'Rehearsal'}<ChevronDownIcon size={10} /></button>}
      groups={[{ items: [
        { id: 'S-19', label: 'Reset rehearsal', icon: <ResetIcon /> },
        { id: 'S-19b', label: 'Prepare the next verse' },
        { id: 'S-19c', label: 'Start with a passage' },
      ] }, { items: [
        { id: 'simulate', label: 'Simulate next match' },
        { id: 'hidden', label: 'Simulate hidden word' },
        { id: 'fault', label: fault ? 'Cancel send failure' : 'Fail next send', icon: <WarningIcon /> },
      ] }]} onSelect={({ id }) => id === 'fault' ? toggleFault() : id === 'simulate' || id === 'hidden' ? simulate(id === 'hidden') : reset(id)} />
    <div className="ad-header-end">
      <button className="ad-quiet ad-shortcuts" onClick={shortcuts} aria-label="Shortcuts"><kbd>?</kbd><span>Shortcuts</span></button>
      <Clock />
      {document.fullscreenEnabled && <button className="ad-quiet" aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
        onClick={() => full ? document.exitFullscreen() : document.documentElement.requestFullscreen()}>
        {full ? <MinimizeIcon size={17} /> : <ExpandIcon size={17} />}
      </button>}
    </div>
  </header>
}

