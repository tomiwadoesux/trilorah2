import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import * as I from '../../../ui/icons'
import { Layout, Head, ReadyPreview, Mobile, Settings, type Modal, type Screen } from './Layout'
import { LivePlayback } from './Playback'
import { ScreenContext, ScreenMenu, useScreens } from './Screens'
import { useSources, mediaOf, nextLyric, songOf } from './content'
import { Editor, useDesign } from './Editor'
import { Schedule } from './Schedule'
import { idOf, tagged, usePlan } from './plan'
import { savedTheme } from './theme'
import { MaskedSpeech } from '../../../ui/MaskedSpeech'
import { matches, examples } from '../action/Listening'
import { ChapterPicker, Dialog, ShortcutGuide } from '../action/Overlays'
import { SongForm, VersePane, type Tab } from './Books'
import { useOperatorKeys } from '../action/useOperatorKeys'
import { start, transport } from '../action/transport'
import { Library, sameChapter, sameSlide, type Bible, type Chapter, type Direction, type Reading, type Result } from '../action/readings'
import dataUrl from '../action/readings.json.gz?url&inline'
import './desk.css'
import './precision.css'
import './schedule.css'
import './stage.css'
import './cards.css'

const psalm = { book: 18, chapter: 23, version: 'KJV' }
const john = { book: 42, chapter: 10, version: 'KJV' }
function Studio({library,open}:{library:Library;open:Screen}) {
  const screens=useScreens()
  const [state,dispatch] = useReducer(transport,library,b => start(b.read(psalm,1)!,b.read(john,11),b.read({...psalm,chapter:22},31)!))
  const [page,showPage]=useState<Screen>(open)
  const [active,setActive]=useState(savedTheme)
  const [skin,setSkin]=useState<'Dark'|'Light'>(()=>localStorage.getItem('tri.studio.skin')==='Light'?'Light':'Dark')
  const design=useDesign(active)
  const [focus,full]=useState(false)
  const { live, ready, mode, linked, history } = state

  const [chapter, setChapter] = useState<Chapter>(psalm)
  const [locate, setLocate] = useState<Reading | null>(live)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>('Verses')
  const [cursor, setCursor] = useState(-1)
  const [saved, setSaved] = useState(() => [library.read(john,11)!, library.read({ ...psalm,book:22,chapter:40 },11)!, library.read(psalm, 4)!])
  const [pinned, setPinned] = useState(false)
  const [overlay, setOverlay] = useState<Modal>(null)
  const [listening, setListening] = useState(true)
  const [latest, setLatest] = useState(0)
  const [spoken, setSpoken] = useState(false)
  const [notice, setNotice] = useState('')
  const sources=useSources(setNotice)
  const details=usePlan(library,sources)
  const {order}=details
  const searchBox = useRef<HTMLDivElement>(null)
  const input = () => searchBox.current?.querySelector('input')
  const heard = useMemo(() => matches(library, chapter.version, latest), [library, chapter.version, latest])
  const searching = spoken || !!query
  const showing = linked && mode === 'live'
  const canSend = linked && !!ready && !(showing && sameSlide(ready, live))

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(''), 2300)
    return () => window.clearTimeout(id)
  }, [notice])

  // Advancing Live and receiving speech must not scroll the operator away
  // from the chapter currently being scanned.
  const collection = tab === 'History' ? history : tab === 'Saved' ? saved : null
  const activeMatches = spoken ? heard : null
  const rows: Result[] = useMemo(() => {
    if(tab==='Songs')return sources.lyrics
    if(tab==='Media')return sources.pictures
    if (activeMatches) return activeMatches.map(({ item, phrase }) => ({ item, heard: phrase }))
    if (query.trim()) return library.search(query, chapter)
    if (collection) return collection.map(item => ({ item }))
    return library.chapter(chapter).flatMap((text, i) =>
      text ? [{ item: library.read(chapter, i)! }] : [])
  }, [library, query, activeMatches, chapter, collection,tab,sources.lyrics,sources.pictures])

  function clearSearch() {
    setQuery('')
    setSpoken(false)
    setCursor(-1)
    input()?.blur()
  }
  function switchTab(next: Tab) {
    details.dismiss()
    clearSearch()
    setTab(next)
  }
  function browse(at: Chapter, position: Reading | null = null) {
    switchTab('Verses')
    setChapter({ book: at.book, chapter: at.chapter, version: at.version })
    setLocate(position)
    setOverlay(null)
  }
  function goTo(item: Reading) {
    if (item.book >= 0) browse(item, item)
  }
  function locateReading(item:Reading){
    if(item.book>=0){navigate('Live');goTo(item);return}
    const song=songOf(item)
    if(song){navigate('Live');switchTab('Songs');sources.showSong(song.id);setCursor(item.slide.index-1)}
    else if(mediaOf(item)){navigate('Live');switchTab('Media');setCursor(sources.pictures.findIndex(r=>sameSlide(r.item,item)))}
    else navigate('Schedule')
  }
  function changeQuery(text: string) {
    setTab('Verses')
    setSpoken(false)
    setQuery(text)
    setCursor(text.trim() ? 0 : -1)
  }
  function prepare(item: Reading | null, keepPreview = false) {
    if (!item) return
    if(item.book>=0)goTo(item)
    setPinned(keepPreview && !(showing && sameSlide(item, live)))
    setOverlay(null)
    if (showing && sameSlide(item, live)) {
      setNotice(item.title + ' is already live')
      dispatch({ kind: 'prepare', item: null })
      return
    }
    dispatch({ kind: 'prepare', item })
  }
  function select({ item, openChapter }: Result, extend = false) {
    if (openChapter) return browse(item)
    if (extend && !searching && tab === 'Verses' && locate && sameChapter(item, locate)) {
      const n = locate.slide.verseStart
      const range = library.read(item, Math.min(n, item.first), Math.max(n, item.first))
      if (range) return prepare(range)
    }
    prepare(item)
  }
  function changeVersion(version: string) {
    if (chapter.version === version) return
    const candidate = ready ?? live
    if (candidate.book >= 0) {
      const translated = library.translate(candidate, version)
      if (!translated) return setNotice(candidate.title + ' is unavailable in ' + version)
      dispatch({ kind: 'prepare', item: showing && sameSlide(live, translated) ? null : translated })
    }
    setChapter({ ...chapter, version })
    if (locate) setLocate(library.translate(locate, version))
    setCursor(searching ? 0 : -1)
    setPinned(false)
  }
  function bookmark(item: Reading) {
    setSaved(items => items.some(v => sameSlide(v, item)) ?
      items.filter(v => !sameSlide(v, item)) : [item, ...items])
    setCursor(-1)
  }
  function highlight(n: Direction) {
    if (!rows.length) return
    setCursor(i => i === -1 ? (n === 1 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, i + n)))
  }
  function unstage() {
    setPinned(false)
    dispatch({ kind: 'prepare', item: null })
  }
  function adjacent(base:Reading,n:Direction){
    if(mediaOf(base))return null
    const id=idOf(base)
    if(base.book===-1){
      const at=details.indexOf(base)
      return at<0?null:order[at+n]??null
    }
    const item=songOf(base)?nextLyric(base,n):library.adjacent(base,n,[])
    if(!item||!id)return item
    return item.book<0||item.first===base.first&&item.last===base.last&&item.chapter===base.chapter&&item.book===base.book?tagged(item,id):item
  }
  function stepReady(n: Direction) {
    prepare(adjacent(ready ?? live,n),pinned)
  }
  function stepLive(n: Direction) {
    const item = adjacent(live,n)
    if (!linked || !item) return
    dispatch({ kind: 'step', item })
    if (sameSlide(ready, item)) setPinned(false)
  }
  function send() {
    if (canSend && ready) {
      setPinned(false)
      dispatch({ kind: 'send', item: ready })
    }
  }
  function undo() {
    const item = state.back.at(-1)
    if (item && linked) {
      setPinned(false)
      dispatch({ kind: 'undo', item })
    }
  }
  function toggleText() {
    if(mediaOf(live))return
    dispatch({ kind: 'display', mode: mode === 'live' ? 'clear' : 'live' })
  }
  function simulate(hidden = false) {
    if (!listening) return setNotice('Resume listening to simulate a match')
    setLatest(i => hidden ? examples.length - 4 : i + 1)
  }
  function navigate(next:Screen){
    if(page!==next)clearSearch()
    details.dismiss()
    setOverlay(null)
    setPinned(false)
    full(false)
    showPage(next)
  }
  function changeSkin(){
    const value=skin==='Dark'?'Light':'Dark'
    setSkin(value)
    try{localStorage.setItem('tri.studio.skin',value)}catch { /* For this window only */ }
  }
  function black(){
    dispatch({kind:'display',mode: mode==='black'?'live':'black'})
  }
  const shortcuts = () => setOverlay('Shortcuts')
  useEffect(()=>{
    if(page!=='Themes'||overlay)return
    const help=(event:KeyboardEvent)=>{
      if(event.key==='?'&&!(event.target as Element).closest('input,select,textarea')){
        event.preventDefault();setOverlay('Shortcuts')
      }
    }
    window.addEventListener('keydown',help)
    return ()=>window.removeEventListener('keydown',help)
  },[page,overlay])
  const { holding, armed } = useOperatorKeys({
    suspended:()=> !overlay&&(page==='Themes'||!!document.querySelector('.sk-cue-form')),
    overlay: !!overlay, searching, shortcuts, stepLive, stepReady, undo, toggleText, send,
    highlight:n=>{if(page==='Live')highlight(n)},
    focusSearch: (text = '') => {
      if(page==='Schedule')navigate('Live')
      changeQuery(text)
      if(page==='Schedule'||tab==='Songs'||tab==='Media')requestAnimationFrame(()=>input()?.focus())
      else input()?.focus()
    },
    select: () => { if (page==='Live'&&rows[cursor]) select(rows[cursor]) },
    escape: () => {
      if (overlay) setOverlay(null)
      else if(page==='Themes')return
      else if(focus) full(false)
      else if (searching || document.activeElement === input()) clearSearch()
      else if (pinned) setPinned(false)
      else if (state.failed) dispatch({ kind: 'dismiss' })
      else if (cursor >= 0) setCursor(-1)
      else unstage()
    },
  })
  const output=screens.selected
  return <ScreenContext.Provider value={output}><main className="sk-app" data-skin={skin} style={{'--screen-aspect':output.w/output.h} as React.CSSProperties} data-page={page} onMouseDownCapture={e=>{
    if((e.target as Element).closest('[draggable=true]'))return
    if((e.target as Element).closest('button')){
      e.preventDefault()
      if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
    }
  }}>
    {!focus&&<Head dark={skin==='Dark'} toggleSkin={changeSkin} overlay={overlay} service={details.plan.name} count={details.plan.cues.length} page={page} go={navigate} open={setOverlay} linked={linked}/>}
    <LivePlayback key={mediaOf(live)?.key??'slides'}>
    {page==='Themes'?<Editor design={design} sample={mediaOf(live)?history.find(r=>r.book>=0)??library.read(psalm,1)!:live} state={state} active={active} blocked={!!overlay} note={setNotice}
      apply={()=>{setActive(design.timeline.now);setNotice('Theme applied to Live')}}/>:
      <Layout state={state} theme={active} heard={heard} prepare={prepare} simulate={()=>simulate()} listening={listening} pause={()=>setListening(v=>!v)}
        open={setOverlay} edit={()=>navigate('Themes')} stepLive={stepLive} stepReady={stepReady} send={send} undo={undo} toggleText={toggleText}
        black={black} peek={()=>setPinned(v=>!v)} unstage={unstage} armed={armed} canSend={canSend} focus={focus} full={()=>full(!focus)}
        canStep={n=>!!adjacent(live,n)} canStepReady={n=>!!adjacent(ready??live,n)} locate={locateReading}>
        {page==='Schedule'?<Schedule library={library} sources={sources} open={tab=>{navigate('Live');switchTab(tab)}} details={details} at={chapter} live={showing?live:null} ready={ready} prepare={prepare}/>:<VersePane addToSchedule={details.add} sources={sources} addSong={()=>setOverlay('Add song')} chapter={chapter} query={query} changeQuery={changeQuery} searchBox={searchBox}
          tab={tab} switchTab={switchTab} rows={rows} saved={saved} spoken={spoken} changeVersion={changeVersion}
          current={cursor} locate={locate} live={showing?live:null} ready={ready} goTo={goTo} select={select}
          pickChapter={()=>setOverlay('Choose a chapter')} bookmark={bookmark}
          turn={n=>browse(library.nextChapter(chapter,n)!)} canTurn={n=>!!library.nextChapter(chapter,n)}/>}
      </Layout>}
    </LivePlayback>
    {page!=='Themes'&&ready&&(pinned||holding)&&<ReadyPreview ready={ready} theme={active}
      saved={saved.some(v=>sameSlide(v,ready))} bookmark={()=>bookmark(ready)}
      canStep={n=>!!adjacent(ready,n)} step={stepReady} close={()=>setPinned(false)}/>}
    {details.added&&page==='Live'?<div className="sc-added" role="status">
      <I.CheckIcon size={16}/><span>Added <strong>{details.added.title}</strong> to Schedule</span>
      <button onClick={()=>navigate('Schedule')}>View</button><button onClick={()=>details.undo?.()}>Undo</button>
    </div>:notice&&<div className="sk-notice" role="status">{notice}</div>}
    {overlay&&<Dialog title={overlay} close={()=>setOverlay(null)}>
      {overlay==='Shortcuts'?(page==='Live'?<ShortcutGuide/>:<WorkspaceGuide page={page}/>):overlay==='Choose a chapter'?<ChapterPicker library={library} at={chapter} choose={at=>browse(at)}/>:
      overlay==='Settings'?<Settings skin={skin} toggle={changeSkin} open={setOverlay} listening={listening} pause={()=>setListening(v=>!v)}/>:
      overlay==='Mobile'?<Mobile state={state} theme={active} step={stepLive} send={send} canSend={canSend}/>:
      overlay==='Add song'?<SongForm save={(name,parts)=>{sources.addSong(name,parts);switchTab('Songs');setOverlay(null)}}/>:
      overlay==='Output'?<ScreenMenu screens={screens} linked={linked} link={()=>{dispatch({kind:'connection'});setOverlay(null)}}
        expand={()=>{navigate('Live');full(true)}} close={()=>setOverlay(null)}/>:<div className="sk-dialog-list">
        <button onClick={()=>{navigate('Live');switchTab('Verses');setSpoken(true);setCursor(0);setOverlay(null)}}><I.SearchIcon/>Show matches in the verse list</button>
        {heard.map(({item,phrase,before,after})=>
          <button key={item.range} onClick={()=>prepare(item)}><strong>{item.range} · {item.version}</strong>
            <span>“<MaskedSpeech text={before}/><em><MaskedSpeech text={phrase}/></em><MaskedSpeech text={after}/>”</span></button>)}</div>}
    </Dialog>}
  </main></ScreenContext.Provider>
}

function WorkspaceGuide({page}:{page:'Themes'|'Schedule'}){
  const editor=page==='Themes'
  const groups=editor?[
    {label:'On the canvas',rows:[
      ['Adjust line breaks','Side handle'],['Scale a layer','Corner handle'],['Move 1 px','Arrow keys'],['Move 10 px','Shift + arrows'],
      ['Move on one axis','Shift + drag'],['Ignore snapping','Alt + drag'],['Cancel drag','Esc']]},
    {label:'Editing',rows:[
      ['Edit a value','Click the number'],['Change by 1','↑ or ↓'],['Change by 10','Shift + ↑ or ↓'],['Restore a slider','Double-click'],['Layer actions','Right-click'],
      ['Undo edit','Ctrl or ⌘ + Z'],['Redo edit','Ctrl or ⌘ + Shift + Z']]},
  ]:[
    {label:'Schedule',rows:[
      ['Add from a library','+'],['Prepare an item','Click item'],['Move an item','Drag grip'],['Move focused grip','Alt + ↑ or ↓'],
      ['Close item editor','Esc'],['Find a verse','/']]},
    {label:'Live',rows:[
      ['Enlarge Ready','Hold Space'],['Send Ready','Shift + Enter'],['Next live slide','++ or =='],['Previous live slide','−−'],
      ['Clear or restore text','Space twice'],['Undo live change','Ctrl or ⌘ + Z']]},
  ]
  return <>
    <p>{editor?'Changes stay in Preview until you choose Apply to Live.':'Scheduled times are for planning. Select an item to put it in Ready, then send it when you want it on screen.'}</p>
    <div className="ad-keymap">{groups.map(group=><section key={group.label}><h3>{group.label}</h3>
      {group.rows.map(([label,keys])=><div key={label}><span>{label}</span><kbd>{keys}</kbd></div>)}
    </section>)}</div>
  </>
}

// Isolated from Electron's projector, microphone, settings and live store.
let pending: Promise<Library> | undefined
async function loadLibrary() {
  const response = await fetch(dataUrl)
  const stream = response.body!.pipeThrough(new DecompressionStream('gzip'))
  return new Library(await new Response(stream).json() as Bible)
}

export function FieldDesk(){
  const [library,setLibrary]=useState<Library>()
  const [failed,fail]=useState(false)
  useEffect(()=>{(pending??=loadLibrary()).then(setLibrary,()=>fail(true))},[])
  if(!library)return <div className="sk-start" role="status">{failed?'Could not load the verse library.':'Trilorah'}</div>
  const view=new URLSearchParams(location.search).get('field-desk')||location.hash.slice(1)
  return <Studio open={view==='themes'?'Themes':view==='schedule'?'Schedule':'Live'} library={library}/>
}
