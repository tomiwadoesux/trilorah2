import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  BookIcon, BookmarkIcon, SearchIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon,
  CloseIcon, HistoryIcon, MusicIcon, MediaIcon, PlusIcon, UploadIcon, VideoPlayIcon,
} from '../../../ui/icons'
import { kindOf, mediaOf, songOf, type Sources } from './content'
import { MaskedSpeech } from '../../../ui/MaskedSpeech'
import { chapterTitle, sameChapter, sameSlide, versions, type Chapter, type Direction, type Reading, type Result } from '../action/readings'

export type Tab = 'Verses' | 'Songs' | 'Media' | 'Saved' | 'History'
const tabs = [
  { id: 'Verses', icon: <BookIcon size={18} /> },
  { id: 'Songs', icon: <MusicIcon size={18} /> },
  { id: 'Media', icon: <MediaIcon size={18} /> },
  { id: 'Saved', icon: <BookmarkIcon size={17} /> },
  { id: 'History', icon: <HistoryIcon size={17} /> },
] as const

interface Props {
  addToSchedule:(item:Reading)=>void
  sources:Sources
  addSong:()=>void
  chapter: Chapter
  query: string
  changeQuery: (text: string) => void
  searchBox: RefObject<HTMLDivElement | null>
  tab: Tab
  switchTab: (tab: Tab) => void
  changeVersion: (version: string) => void
  rows: Result[]
  saved: Reading[]
  spoken: boolean
  current: number
  locate: Reading | null
  live: Reading | null
  ready: Reading | null
  goTo: (item: Reading) => void
  pickChapter: () => void
  turn: (step: Direction) => void
  canTurn: (step: Direction) => boolean
  select: (result: Result, extend: boolean) => void
  bookmark: (item: Reading) => void
}

export function VersePane({ addToSchedule,sources,addSong,chapter, query, changeQuery, searchBox, tab, switchTab, changeVersion,
  rows, saved, spoken, current, locate, live, ready, pickChapter, turn, canTurn, select, bookmark }: Props) {
  const list = useRef<HTMLDivElement>(null)
  const files=useRef<HTMLInputElement>(null)
  const [dragging,drag]=useState(false)
  const songs=tab==='Songs',media=tab==='Media'
  const searching = !!query.trim() || spoken
  const browsing = !searching && tab === 'Verses'
  const heading = spoken ? 'From recent speech' : searching ? 'Results' :
    songs?sources.song.title:media?'Media':tab === 'Saved' ? 'Saved verses' : tab === 'History' ? 'Shown live' : chapterTitle(chapter)

  useLayoutEffect(() => {
    const node = list.current!
    const index = current >= 0 ? current : locate && browsing && sameChapter(chapter, locate) ?
      rows.findIndex(row => row.item.first === locate.slide.verseStart) : -1
    if (index < 0) { node.scrollTop = 0; return }
    const row = node.children[index] as HTMLElement | undefined
    if (row) {
      const offset = row.offsetTop - node.scrollTop
      if (index === 0) node.scrollTop = 0
      else if (offset < 0 || offset + row.offsetHeight > node.clientHeight) {
        node.scrollTop = row.offsetTop - (node.clientHeight - row.offsetHeight) / 2
      }
    }
  }, [rows, current, chapter, locate, browsing])

  function schedule(item:Reading,whole=false){
    const title='Add '+item.range+' to schedule'
    return <button className={'sc-queue'+(whole?' whole':'')} aria-label={title} title={title} onClick={()=>addToSchedule(item)}>
      <PlusIcon size={16}/>{whole&&'Add to schedule'}
    </button>
  }
  return <aside className="sk-books">
    <div className="sk-glass sk-library" data-library={tab} data-drop={dragging}
      onDragOver={e=>{if(media&&e.dataTransfer.types.includes('Files')){e.preventDefault();drag(true)}}}
      onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))drag(false)}}
      onDrop={e=>{if(media){e.preventDefault();drag(false);void sources.importFiles(Array.from(e.dataTransfer.files))}}}>
      <header className="sk-source-head">
        <h2><span className="sk-path">Library</span>{tab}</h2>
        <div className="ad-tabs" role="group" aria-label="Content">
          {tabs.map(({id,icon})=><button key={id} aria-label={id} data-hint={id} aria-pressed={id===tab} onClick={()=>switchTab(id)}>
            {icon}</button>)}
        </div>
      </header>
      {songs?<div className="sk-source-bar">
        <label className="sk-select"><select aria-label="Choose song" value={sources.song.id}
          onChange={e=>{switchTab('Songs');sources.showSong(+e.target.value)}}>
          {sources.songs.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select><ChevronDownIcon size={14}/></label>
        <button onClick={addSong}><PlusIcon size={15}/>Add song</button>
      </div>:media?<div className="sk-source-bar">
        <small>Photos and videos</small>
        <button onClick={()=>files.current?.click()}><UploadIcon size={16}/>Import</button>
        <input ref={files} type="file" hidden multiple accept="image/*,video/*" aria-label="Import media" onChange={e=>{
          void sources.importFiles(Array.from(e.target.files??[]));e.target.value=''
        }}/>
      </div>:<>
      <div className="ad-search" data-search="" ref={searchBox}>
        <SearchIcon size={18}/><input aria-label="Find a verse" placeholder="Search verse or phrase" value={query} onChange={e=>changeQuery(e.target.value)}/>
        {searching?<button title="Clear search" onClick={()=>changeQuery('')}><CloseIcon size={17}/></button>:<kbd>/</kbd>}
      </div>
      <div className="ad-chapter">
        {browsing?<button className="ad-heading" onClick={pickChapter}>{heading}<ChevronDownIcon size={14}/></button>:
          <strong className="ad-heading">{heading} <small>{rows.length}{rows.length===100?'+':''}</small></strong>}
        <label className="sk-version">
          <select value={chapter.version} aria-label="Bible version" onChange={e=>changeVersion(e.target.value)}>
            {versions.map(v=><option key={v.value} value={v.value}>{v.label}</option>)}
          </select><ChevronDownIcon size={12}/>
        </label>
        {browsing&&<>{([-1,1] as const).map(n=><button className="sk-turn" title={n===1?'Next chapter':'Previous chapter'} disabled={!canTurn(n)} key={n} onClick={()=>turn(n)}>
          {n===1?<ChevronRightIcon size={16}/>:<ChevronLeftIcon size={16}/>}</button>)}</>}
      </div>
      </>}
    <div className={'ad-rows'+(media?' sk-media-grid':'')} ref={list} role="list" aria-label={heading}>
      {rows.map(({ item, heard, openChapter }, index) => {
        const marked = saved.some(s => sameSlide(s, item))
        const covers = (v: Reading | null) => !openChapter && v && (browsing ?
          sameChapter(v, item) && item.first >= v.slide.verseStart && item.first <= v.slide.verseEnd : sameSlide(v, item))
        const status = covers(live) ? 'Live' : covers(ready) ? 'Ready' : ''
        const asset=mediaOf(item)
        if(media&&asset)return <div key={asset.key} className="sk-tile" role="listitem" data-status={status} data-current={current===index}>
          <button aria-label={'Prepare '+item.title} title={item.title} onClick={()=>select(rows[index],false)}>
            <span>{asset.kind==='Photo'?<img alt="" src={asset.src} draggable={false}/>:<><video muted preload="metadata" src={asset.src}/><VideoPlayIcon size={20}/></>}
              {status&&<b>{status}</b>}</span>
            <strong>{item.title}</strong>
          </button>
          {schedule(item)}
        </div>
        return <div key={index} role="listitem" className="ad-row" data-status={status} data-current={current === index}>
          <button className="ad-pick" data-verse={item.range} onClick={event => select(rows[index], event.shiftKey)}
            title={openChapter ? 'Open chapter' : 'Prepare ' + item.range + ' ' + item.version}>
            {(browsing||songs) && <span className="ad-number">{songs?item.slide.index:item.first}</span>}
            <span className="ad-body">
              {!browsing&&!songs && <strong>{openChapter ? chapterTitle(item) : item.range}
                <small>{kindOf(item)}{songOf(item)?' · '+item.slide.index:''}</small></strong>}
              {heard && <em>“<MaskedSpeech text={heard} />”</em>}
              <span className="sk-row-text">{item.slide.lines[0].text}</span>
            </span>
            {status && <b className={status === 'Live' ? 'ad-live' : 'ad-mint'}><i />{status}</b>}
            {openChapter && <ChevronRightIcon size={15} />}
          </button>
          {!songs&&!openChapter&&schedule(item)}
          {item.book >= 0 && !openChapter && <button className="ad-bookmark" onClick={() => bookmark(item)}
            title={marked ? 'Remove from saved' : 'Save verse'} aria-pressed={marked}
            aria-label={(marked ? 'Unsave ' : 'Save ') + item.range}><BookmarkIcon size={17} /></button>}
        </div>
      })}
      {!rows.length && <div className="ad-no-rows">{searching ?
        'No matches. Try “John 3:16” or a shorter phrase.' : 'Select the bookmark beside a verse to save it here.'}</div>}
    </div>
    {media&&<p className="sk-library-foot">Drop files here. Scheduled files are saved locally.</p>}
    {songs&&rows.length>0&&<div className="sk-library-foot sc-whole-song"><span>{rows.length} {rows.length===1?'slide':'slides'}</span>{schedule(rows[0].item,true)}</div>}
    </div>
  </aside>
}

export function SongForm({save}:{save:Sources['addSong']}){
  const [name,rename]=useState('')
  const [words,write]=useState('')
  const parts=words.trim().split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean)
  return <form className="sk-song-form" onSubmit={e=>{e.preventDefault();if(name.trim()&&parts.length)save(name.trim(),parts)}}>
    <label>Song title<input value={name} autoFocus maxLength={80} onChange={e=>rename(e.target.value)}/></label>
    <label>Lyrics<textarea rows={8} value={words} onChange={e=>write(e.target.value)} placeholder="Leave a blank line between slides."/></label>
    <footer><small>{parts.length} {parts.length===1?'slide':'slides'}</small><button className="sk-primary" disabled={!name.trim()||!parts.length}>Add song</button></footer>
  </form>
}
