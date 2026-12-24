import { useEffect, useState, type ReactNode } from 'react'
import * as I from '../../../ui/icons'
import { MaskedSpeech } from '../../../ui/MaskedSpeech'
import mark from '../../../../web/public/brand/logo/trilorah-hero-light-green.svg'
import type { matches } from '../action/Listening'
import type { Transport } from '../action/transport'
import type { Reading, Direction } from '../action/readings'
import { Display } from './Display'
import { usePlayback } from './Playback'
import { useOutput,proportions } from './Screens'
import { kindOf, itemLocation,mediaOf } from './content'
import type { Theme } from './theme'

export type Modal='Shortcuts'|'Choose a chapter'|'Recent speech'|'Settings'|'Mobile'|'Output'|'Add song'|null
export type Screen='Live'|'Schedule'|'Themes'
type Open=(m:Modal)=>void
function Clock(){
  const [time,set]=useState(new Date())
  useEffect(()=>{const timer=window.setInterval(()=>set(new Date()),1000);return ()=>clearInterval(timer)},[])
  return <time>{time.toLocaleTimeString('en-GB',{hour12:false})}</time>
}
function LiveIcon(){
  return <svg viewBox="0 0 22 22" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="2" fill="currentColor" stroke="none"/><path d="M7.4 7.4a5 5 0 0 0 0 7.2M14.6 7.4a5 5 0 0 1 0 7.2M4.7 4.7a9 9 0 0 0 0 12.6M17.3 4.7a9 9 0 0 1 0 12.6"/>
  </svg>
}
function Keyboard(){
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <rect x="1.5" y="5" width="21" height="14" rx="3"/><path d="M5 9h.5m2.9 0h.5m2.9 0h.5m2.9 0h.5m2.9 0h.5M5 12h.5m2.9 0h.5m2.9 0h.5m2.9 0h.5m2.9 0h.5M8 15h8"/>
  </svg>
}
function Appearance({dark}:{dark:boolean}){
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" fill="none">
    {dark?<><circle cx="12" cy="12" r="4.6"/><path d="M12 1.5v2M12 20.5v2M1.5 12h2M20.5 12h2M4.6 4.6 6 6m12 12 1.4 1.4m-14.8 0L6 18M18 6l1.4-1.4"/></>:
      <path d="M20.7 14.25A9 9 0 0 1 9.75 3.3a9 9 0 1 0 10.95 10.95Z"/>}
  </svg>
}
interface HeadProps {
  page:Screen; go:(p:Screen)=>void; open:Open; linked:boolean
  count:number; service:string; dark:boolean; toggleSkin:()=>void; overlay:Modal
}
export function Head({page,go,open,linked,count,service,dark,toggleSkin,overlay}:HeadProps){
  const output=useOutput()
  const [full,setFull]=useState(!!document.fullscreenElement)
  useEffect(()=>{
    const changed=()=>setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',changed)
    return ()=>document.removeEventListener('fullscreenchange',changed)
  },[])
  const mode=dark?'Switch to light mode':'Switch to dark mode'
  return <header className="sk-head">
    <div className="sk-titlebar">
      <div className="sk-brand"><img src={mark} alt=""/>Trilorah<span aria-hidden="true">/</span><span title={service}>{service}</span></div>
      <div className="sk-status">
        <button onClick={()=>open('Output')} className="sk-output" aria-label="Choose output screen" title="Choose output screen · local preview" aria-haspopup="dialog" aria-expanded={overlay==='Output'}>
          <I.PresentationIcon size={16}/><strong>{output.name}</strong>{output.source==='test'&&<em>Dev</em>}
          <small><i className={'sk-dot '+(!linked?'red':output.source==='test'?'yellow':'')}/>{linked?output.w+' × '+output.h:'Disconnected'}</small>
          <span className="sk-dropdown-end"><I.ChevronDownIcon size={12}/></span>
        </button>
        <button className="sk-keys" title="Keyboard shortcuts" aria-label="Keyboard shortcuts" aria-haspopup="dialog" aria-expanded={overlay==='Shortcuts'} onClick={()=>open('Shortcuts')}><Keyboard/><span>Shortcuts</span></button>
        <span className="sk-divider"/><Clock/><span className="sk-divider"/>
        <button className="sk-icon" title={mode} aria-label={mode} onClick={toggleSkin}><Appearance dark={dark}/></button>
      </div>
    </div>
    <nav aria-label="Workspace">
      <button aria-pressed={page==='Live'} onClick={()=>go('Live')}><LiveIcon/>Live</button>
      <button aria-label="Schedule" aria-pressed={page==='Schedule'} onClick={()=>go('Schedule')}><I.CalendarIcon size={16}/>Schedule<small className="sc-count">{count}</small></button>
      <button aria-pressed={page==='Themes'} onClick={()=>go('Themes')}><I.PaletteIcon size={17}/>Themes</button>
      <button className="sk-mobile" aria-haspopup="dialog" aria-expanded={overlay==='Mobile'} onClick={()=>open('Mobile')}><I.PhoneIcon size={16}/>Mobile</button>
      <button aria-haspopup="dialog" aria-expanded={overlay==='Settings'} onClick={()=>open('Settings')}><I.SettingsIcon size={16}/>Settings</button>
      <span className="sk-divider"/>
      <button className="sk-icon" title={full?'Exit full screen':'Full screen'} onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen();else void document.documentElement.requestFullscreen().catch(()=>open('Output'))}}>{full?<I.MinimizeIcon size={17}/>:<I.ExpandIcon size={17}/>}</button>
    </nav>
  </header>
}
interface LiveProps {
  state:Transport;theme:Theme;children:ReactNode;heard:ReturnType<typeof matches>
  prepare:(item:Reading)=>void;simulate:()=>void;listening:boolean;pause:()=>void
  open:Open;edit:()=>void;stepLive:(n:Direction)=>void;stepReady:(n:Direction)=>void;send:()=>void
  undo:()=>void;toggleText:()=>void;black:()=>void;peek:()=>void;unstage:()=>void
  canSend:boolean;armed:string|null;focus:boolean;full:()=>void;canStep:(n:Direction)=>boolean
  canStepReady:(n:Direction)=>boolean;locate:(r:Reading)=>void
}
const bars=Array.from({length:76},(_,i)=>Math.round(4+Math.abs(Math.sin(i*2.9)*Math.cos(.58*i)*25)+Math.cos(i*.173)*3))
export function Layout({state,theme,children,heard,prepare,simulate,listening,pause,open,edit,stepLive,stepReady,send,
  undo,toggleText,black,peek,unstage,canSend,armed,focus,full,canStep,canStepReady,locate}:LiveProps){
  const {live,ready,linked,mode}=state
  const playback=usePlayback()
  const output=useOutput()
  const phrase=heard[0]
  const onAir=linked&&mode==='live'
  const title=!linked?'Disconnected':mode==='clear'?'Text cleared':mode==='black'?'Blackout':'Live'
  return <div className={'sk-layout'+(focus?' focus':'')}>
    <section className="sk-stage" aria-label="Live monitor" data-live={live.title}>
      <Display reading={live} theme={theme} mode={linked?mode:'black'} bleed playing/>
      <div className="sk-monitor-row">
        <button className="sk-livebadge" onClick={()=>locate(live)} title={itemLocation(live)}>
          <i className={'sk-dot '+(onAir?'red':'yellow')}/>{title}<span/>{kindOf(live)}
          {live.slide.total>1&&<small>{live.slide.index} / {live.slide.total}</small>}
        </button>
        {!focus&&<button className="sk-screen-label" onClick={()=>open('Output')} title="Screen dimensions">
          {proportions(output)}<I.ChevronDownIcon size={12}/></button>}
        <div className="sk-monitor-actions">
          {!focus&&<button onClick={edit} title="Edit theme" aria-label="Edit theme"><I.PaletteIcon size={18}/></button>}
          <button onClick={full} title={focus?'Return to controls':'Expand Live'}>{focus?<I.MinimizeIcon size={18}/>:<I.ExpandIcon size={18}/>}</button>
        </div>
      </div>
      {!onAir&&<button className="sk-restore" onClick={()=>!linked?open('Output'):mode==='black'?black():toggleText()}>
        <I.PresentationIcon/>{linked?'Restore Live':'Output settings'}</button>}
    </section>
    {children}
    <section className="sk-glass sk-mic">
      <div className="sk-panel-top">
        <h2><I.MicIcon size={16}/>{listening?'Listening':'Paused'}</h2>
        <button onClick={simulate} disabled={!listening} title="Simulate next speech match"><I.SwapIcon size={16}/></button>
        <span className="sk-divider"/><button className="sk-sq" title={listening?'Pause listening':'Resume listening'} onClick={pause}>{listening?<I.PauseIcon/>:<I.PlayIcon/>}</button>
      </div>
      <div className={'sk-wave'+(!listening?' off':'')} aria-hidden="true">{bars.map((v,i)=><i key={i} style={{height:v+'px',animationDelay:-i*.162+'s'}}/>)}</div>
      <button className="sk-transcript" title={'Prepare '+phrase.item.range} onClick={()=>prepare(phrase.item)}>
        “<MaskedSpeech text={phrase.before}/><em><MaskedSpeech text={phrase.phrase}/></em><MaskedSpeech text={phrase.after}/>”
      </button>
    </section>
    <section className="sk-glass sk-matches">
      <div className="sk-panel-top">
        <h2><I.SoundwaveIcon size={16}/>Speech matches</h2><button title="View all speech matches" onClick={()=>open('Recent speech')}><I.ArrowUpRightIcon size={16}/></button>
      </div>
      <div className="sk-results">{heard.slice(0,2).map(({item,phrase})=>
        <button key={item.range} title={'Prepare '+item.range} onClick={()=>prepare(item)}>
          <span><b>{item.range}</b><small>“<MaskedSpeech text={phrase}/>”</small></span><I.ChevronRightIcon size={15}/></button>)}</div>
    </section>
    <section className="sk-glass sk-deck">
      <div className="sk-panel-top"><h2><I.PresentationIcon size={16}/>Live controls</h2>
        <button title="Undo last live change · Ctrl Z" onClick={undo} disabled={!linked||!state.back.length}><I.UndoIcon size={16}/>Undo</button>
      </div>
      <div className="sk-skip">
        <button aria-label={live.book<0?'Previous live slide':'Previous live verse'} title="Previous Live · −−" data-armed={armed==='previous'} onClick={()=>stepLive(-1)} disabled={!linked||!canStep(-1)}><I.ChevronLeftIcon size={20}/></button>
        <button onClick={()=>locate(live)} title={itemLocation(live)}>{live.title}</button>
        <button aria-label={live.book<0?'Next live slide':'Next live verse'} title="Next Live · ++" data-armed={armed==='next'} onClick={()=>stepLive(1)} disabled={!linked||!canStep(1)}><I.ChevronRightIcon size={20}/></button>
      </div>
      <div className="sk-cut">
        {mediaOf(live)?.kind==='Video'?<button onClick={playback.toggle} disabled={!onAir} title="Local video preview · muted">
          {playback.paused?<><I.PlayIcon size={16}/>Play video</>:<><I.PauseIcon size={16}/>Pause video</>}</button>:
        <button onClick={toggleText} disabled={!linked||!!mediaOf(live)} aria-pressed={mode==='clear'} data-armed={armed==='space'} title="Clear or restore text · Space twice">
          {mode==='clear'?<I.EyeIcon size={16}/>:<I.EyeOffIcon size={16}/>}{mode==='clear'?'Restore':'Clear text'}</button>}
        <button onClick={black} disabled={!linked} aria-pressed={mode==='black'}><i/>{mode==='black'?'Restore':'Blackout'}</button>
      </div>
    </section>
    <section className="sk-glass sk-ready">
      <div className="sk-panel-top">
        <h2><i className="sk-dot"/>Ready</h2>
        <button title="Previous ready slide" disabled={!canStepReady(-1)} onClick={()=>stepReady(-1)}><I.ChevronLeftIcon size={16}/></button>
        <button title="Next ready slide" disabled={!canStepReady(1)} onClick={()=>stepReady(1)}><I.ChevronRightIcon size={16}/></button>
        <span className="sk-divider"/><button title="Remove from Ready" disabled={!ready} onClick={unstage}><I.CloseIcon size={16}/></button>
      </div>
      <div className="sk-ready-content">
        <button className="sk-window" title="Enlarge Ready · Hold Space" onClick={peek} disabled={!ready}>
          {ready?<><Display reading={ready} theme={theme}/><I.ExpandIcon size={14}/></>:<I.PresentationIcon size={26}/>}
        </button>
        <div>
          {ready?<button className="sk-ready-ref" data-ready={ready.title} title={itemLocation(ready)} onClick={()=>locate(ready)}>
            {ready.title}<small>{kindOf(ready)}{ready.slide.total>1?' · '+ready.slide.index+' / '+ready.slide.total:''}</small></button>
            :<span className="sk-wait">Nothing ready</span>}
          <button className="sk-primary" onClick={send} disabled={!canSend} title="Send Ready · Shift + Enter">Go live <kbd>⇧ ↵</kbd></button>
        </div>
      </div>
    </section>
  </div>
}
interface PreviewProps {
  ready:Reading;theme:Theme;saved:boolean;bookmark:()=>void;close:()=>void
  canStep:(n:Direction)=>boolean;step:(n:Direction)=>void
}
export function ReadyPreview({ready,theme,saved,bookmark,close,canStep,step}:PreviewProps){
  return <div className="sk-peek" onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div role="region" aria-label="Enlarged Ready preview">
      <div className="sk-panel-top">
        <h2><i className="sk-dot"/><span className="sk-path">Ready</span><span className="sk-path">{kindOf(ready)}</span><span>{ready.title}</span></h2>
        {ready.book>=0&&<>
          <button className="sk-mark" aria-label="Save Ready verse" title={saved?'Remove from saved':'Save verse'} aria-pressed={saved} onClick={bookmark}>
            <I.BookmarkIcon size={16}/><span>{saved?'Saved':'Save'}</span></button>
          <span className="sk-divider"/>
        </>}
        <button title="Previous preview slide" onClick={()=>step(-1)} disabled={!canStep(-1)}><I.ChevronLeftIcon size={16}/></button>
        <button title="Next preview slide" onClick={()=>step(1)} disabled={!canStep(1)}><I.ChevronRightIcon size={16}/></button>
        <span className="sk-divider"/>
        <button title="Close preview" onClick={close}><I.CloseIcon size={16}/></button>
      </div>
      <div className="sk-window" onClick={close}><Display theme={theme} reading={ready}/></div>
    </div>
  </div>
}
export function Settings({skin,toggle,open,listening,pause}:{skin:string;toggle:()=>void;open:Open;listening:boolean;pause:()=>void}){
  return <div className="sk-preferences">
    <button onClick={toggle}>Interface<span>{skin}<I.SwapIcon/></span></button>
    <button onClick={pause}>Sample speech<span>{listening?'Listening':'Paused'}<I.MicIcon/></span></button>
    <button onClick={()=>open('Output')}>Output<I.ChevronRightIcon/></button>
    <button onClick={()=>open('Shortcuts')}>Keyboard shortcuts<I.ChevronRightIcon/></button>
  </div>
}
export function Mobile({state,theme,step,send,canSend}:{state:Transport;theme:Theme;step:(n:Direction)=>void;send:()=>void;canSend:boolean}){
  return <div className="sk-remote">
    <p>Try the remote controls here. This rehearsal runs on this device.</p>
    <div className="sk-window"><Display theme={theme} reading={state.live} mode={state.linked?state.mode:'black'}/></div>
    <div className="sk-skip"><button title="Previous live slide" onClick={()=>step(-1)}><I.ChevronLeftIcon/></button>
      <strong>{state.live.title}</strong><button title="Next live slide" onClick={()=>step(1)}><I.ChevronRightIcon/></button></div>
    <button className="sk-primary" disabled={!canSend} onClick={send}>{canSend?'Send '+state.ready?.title:'Nothing ready'}</button>
  </div>
}
