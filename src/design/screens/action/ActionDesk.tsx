import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Header } from './Header'
import { Stage } from './Stage'
import { MaskedSpeech } from '../../../ui/MaskedSpeech'
import { Listening, matches, examples } from './Listening'
import { ChapterPicker, Dialog, ShortcutGuide } from './Overlays'
import { VersePane, type Tab } from './VersePane'
import { useOperatorKeys } from './useOperatorKeys'
import { start, transport } from './transport'
import { Library, announcement, sameChapter, sameSlide, type Bible, type Chapter, type Direction, type Reading, type Result } from './readings'
import dataUrl from './readings.json.gz?url&inline'
import './action.css'

const psalm = { book: 18, chapter: 23, version: 'KJV' }
const john = { book: 42, chapter: 3, version: 'KJV' }
const kings = { book: 10, chapter: 18, version: 'KJV' }

function initial(library: Library, preset: string) {
  const ready = preset === 'S-19b' ? library.read(psalm, 3) :
    preset === 'S-19c' ? library.read(kings, 41, 46) : library.read(john, 16)
  return start(library.read(psalm, 2)!, ready, library.read(psalm, 1)!)
}

type Overlay = 'Shortcuts' | 'Choose a chapter' | 'Recent speech' | null

function Rehearsal({ library, preset, reset }: { library: Library; preset: string; reset: (preset: string) => void }) {
  const [state, dispatch] = useReducer(transport, preset, id => initial(library, id))
  const { live, ready, mode, linked, history } = state
  const order = useMemo(() => [
    announcement('Welcome', 'Sunday service', 'Welcome'),
    library.read(psalm, 1, 6)!,
    library.read({ ...john, chapter: 10 }, 11)!,
    library.read({ ...psalm, book: 22, chapter: 40 }, 11)!,
    announcement('Closing prayer', 'Closing prayer', 'Sunday service'),
  ], [library])

  const [chapter, setChapter] = useState<Chapter>(preset === 'S-19c' ? kings : psalm)
  const [locate, setLocate] = useState<Reading | null>(preset === 'S-19c' ? ready : live)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>('Verses')
  const [cursor, setCursor] = useState(-1)
  const [saved, setSaved] = useState(() => [order[2], order[3], library.read(psalm, 4)!])
  const [pinned, setPinned] = useState(false)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [listening, setListening] = useState(true)
  const [latest, setLatest] = useState(0)
  const [spoken, setSpoken] = useState(false)
  const [notice, setNotice] = useState('')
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
    if (activeMatches) return activeMatches.map(({ item, phrase }) => ({ item, heard: phrase }))
    if (query.trim()) return library.search(query, chapter)
    if (collection) return collection.map(item => ({ item }))
    return library.chapter(chapter).flatMap((text, i) =>
      text ? [{ item: library.read(chapter, i)! }] : [])
  }, [library, query, activeMatches, chapter, collection])

  function clearSearch() {
    setQuery('')
    setSpoken(false)
    setCursor(-1)
    input()?.blur()
  }
  function switchTab(next: Tab) {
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
  function changeQuery(text: string) {
    setTab('Verses')
    setSpoken(false)
    setQuery(text)
    setCursor(text.trim() ? 0 : -1)
  }
  function prepare(item: Reading | null) {
    if (!item) return
    goTo(item)
    setPinned(false)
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
  function stepReady(n: Direction) {
    prepare(library.adjacent(ready ?? live, n, order))
  }
  function stepLive(n: Direction) {
    const item = library.adjacent(live, n, order)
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
    dispatch({ kind: 'display', mode: mode === 'live' ? 'clear' : 'live' })
  }
  function simulate(hidden = false) {
    if (!listening) return setNotice('Resume listening to simulate a match')
    setLatest(i => hidden ? examples.length - 4 : i + 1)
  }
  const shortcuts = () => setOverlay('Shortcuts')
  const { holding, armed } = useOperatorKeys({
    overlay: !!overlay, searching: !!query, shortcuts, stepLive, stepReady, undo, toggleText, send, highlight,
    focusSearch: (text = '') => { changeQuery(text); input()?.focus() },
    select: () => { if (rows[cursor]) select(rows[cursor]) },
    escape: () => {
      if (overlay) setOverlay(null)
      else if (searching || document.activeElement === input()) clearSearch()
      else if (pinned) setPinned(false)
      else if (state.failed) dispatch({ kind: 'dismiss' })
      else if (cursor >= 0) setCursor(-1)
      else unstage()
    },
  })
  return <main className="action-desk" onMouseDownCapture={e => {
    // Pointer operations return typing to the operator shortcuts. Tab focus
    // and native text editing stay intact for keyboard users.
    if ((e.target as Element).closest('button')) {
      e.preventDefault()
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    }
  }}>
    <Header order={order} prepare={prepare} reset={reset} fault={state.fault}
      toggleFault={() => dispatch({ kind: 'fault' })} shortcuts={shortcuts} simulate={simulate} />
    <div className="ad-layout">
      <div className="ad-left">
        <Stage state={state} dispatch={dispatch} stepLive={stepLive} stepReady={stepReady} undo={undo} send={send}
          unstage={unstage} toggleText={toggleText} armed={armed}
          preview={!!ready && (pinned || holding) && !state.failed} togglePeek={() => setPinned(p => !p)}
          canStep={(which, n) => !!library.adjacent(which === 'live' ? live : ready ?? live, n, order)} />
        <Listening heard={heard} listening={listening} pause={() => setListening(v => !v)} simulate={simulate}
          transcript={() => setOverlay('Recent speech')} prepare={prepare}
          find={() => { switchTab('Verses'); setSpoken(true); setCursor(0) }} />
      </div>
      <VersePane chapter={chapter} query={query} changeQuery={changeQuery} searchBox={searchBox}
        tab={tab} switchTab={switchTab} rows={rows} saved={saved} spoken={spoken} changeVersion={changeVersion}
        current={cursor} locate={locate} live={showing ? live : null} ready={ready} goTo={goTo} select={select}
        pickChapter={() => setOverlay('Choose a chapter')} bookmark={bookmark}
        turn={n => browse(library.nextChapter(chapter, n)!)} canTurn={n => !!library.nextChapter(chapter, n)} />
    </div>
    {notice && <div className="ad-notice" role="status">{notice}</div>}
    {overlay && <Dialog title={overlay} close={() => setOverlay(null)}>
      {overlay === 'Shortcuts' ? <ShortcutGuide /> : overlay === 'Choose a chapter' ?
        <ChapterPicker library={library} at={chapter} choose={at => browse(at)} /> :
        <div className="ad-heard">{heard.map(({ item, phrase, before, after }) =>
          <button key={item.range} onClick={() => prepare(item)}>
            <strong>{item.range} · {item.version}</strong>
            <span>“<MaskedSpeech text={before} /><em><MaskedSpeech text={phrase} /></em><MaskedSpeech text={after} />”</span>
          </button>)}</div>}
    </Dialog>}
  </main>
}

// Isolated from Electron's projector, microphone, settings and live store.
let pending: Promise<Library> | undefined
async function loadLibrary() {
  const response = await fetch(dataUrl)
  const stream = response.body!.pipeThrough(new DecompressionStream('gzip'))
  return new Library(await new Response(stream).json() as Bible)
}

export function ActionDesk() {
  const [library, setLibrary] = useState<Library>()
  const [error, setError] = useState(false)
  const [scene, setScene] = useState({ preset: new URLSearchParams(location.search).get('action-rehearsal') || 'S-19', id: 0 })
  useEffect(() => {
    const request = pending ??= loadLibrary()
    request.then(setLibrary, () => setError(true))
  }, [])
  if (!library) return <main className="ad-loading" role="status">{error ? 'Unable to load rehearsal readings.' : 'Opening rehearsal…'}</main>
  return <Rehearsal key={scene.id} preset={scene.preset} library={library}
    reset={preset => setScene({ preset, id: scene.id + 1 })} />
}

