import { useLayoutEffect, useRef, type RefObject } from 'react'
import {
  BookIcon, BookmarkIcon, Button, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon,
  CloseIcon, HistoryIcon, PresentationIcon, SearchField, Select,
} from '../../../ui'
import { MaskedSpeech } from '../../../ui/MaskedSpeech'
import { Panel } from '../parts'
import { chapterTitle, sameChapter, sameSlide, versions, type Chapter, type Direction, type Reading, type Result } from './readings'

export type Tab = 'Verses' | 'Saved' | 'History'
const tabs = [
  { id: 'Verses', icon: <BookIcon size={18} /> },
  { id: 'Saved', icon: <BookmarkIcon size={17} /> },
  { id: 'History', icon: <HistoryIcon size={17} /> },
] as const

interface Props {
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

export function VersePane({ chapter, query, changeQuery, searchBox, tab, switchTab, changeVersion,
  rows, saved, spoken, current, locate, live, ready, goTo, pickChapter, turn, canTurn, select, bookmark }: Props) {
  const list = useRef<HTMLDivElement>(null)
  const searching = !!query.trim() || spoken
  const browsing = !searching && tab === 'Verses'
  const heading = spoken ? 'From recent speech' : searching ? 'Results' :
    tab === 'Saved' ? 'Saved verses' : tab === 'History' ? 'Shown live' : chapterTitle(chapter)
  const distinct = ready && ready.book >= 0 && !sameChapter(ready, chapter)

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

  return <Panel bare className="ad-card ad-library" bodyClass="ad-verses">
    <div className="ad-tabs">
      {tabs.map(({ id, icon }) => <button key={id} aria-pressed={id === tab} onClick={() => switchTab(id)}>
        {icon}{id}{id === 'Saved' && <small>{saved.length}</small>}
      </button>)}
      <Select key={chapter.version} className="ad-version" value={chapter.version} onChange={changeVersion}
        options={versions} menuMinWidth={245} preserveCase guideId="translation" />
    </div>
    <div className="ad-search" data-search="" ref={searchBox}>
      <SearchField ariaLabel="Search a reference or phrase" placeholder="Search a reference or phrase"
        value={query} onChange={changeQuery} operatorSearch />
      {searching ? <button className="ad-quiet" onClick={() => changeQuery('')} aria-label="Clear search"><CloseIcon size={17} /></button> : <kbd>/</kbd>}
    </div>
    <div className="ad-chapter">
      {browsing ? <>
        <button className="ad-heading" onClick={pickChapter}>{heading}<ChevronDownIcon size={15} /></button>
        <Button label="" tone="ash" className="ad-control" title="Previous chapter" disabled={!canTurn(-1)}
          icon={<ChevronLeftIcon size={16} />} onClick={() => turn(-1)} />
        <Button label="" tone="ash" className="ad-control" title="Next chapter" disabled={!canTurn(1)}
          icon={<ChevronRightIcon size={16} />} onClick={() => turn(1)} />
      </> : <><h2 className="ad-heading">{heading}</h2><small>{rows.length}{rows.length === 100 ? '+' : ''}</small></>}
    </div>
    <div className="ad-rows" ref={list} role="list" aria-label={heading}>
      {rows.map(({ item, heard, openChapter }, index) => {
        const marked = saved.some(s => sameSlide(s, item))
        const covers = (v: Reading | null) => !openChapter && v && (browsing ?
          sameChapter(v, item) && item.first >= v.slide.verseStart && item.first <= v.slide.verseEnd : sameSlide(v, item))
        const status = covers(live) ? 'Live' : covers(ready) ? 'Ready' : ''
        return <div key={index} role="listitem" className="ad-row" data-status={status} data-current={current === index}>
          <button className="ad-pick" data-verse={item.range} onClick={event => select(rows[index], event.shiftKey)}
            title={openChapter ? 'Open chapter' : 'Prepare ' + item.range + ' ' + item.version}>
            {browsing && <span className="ad-number">{item.first}</span>}
            <span className="ad-body">
              {!browsing && <strong>{openChapter ? chapterTitle(item) : item.range}
                <small>{item.version}</small></strong>}
              {heard && <em>“<MaskedSpeech text={heard} />”</em>}
              <span>{item.slide.lines[0].text}</span>
            </span>
            {status && <b className={status === 'Live' ? 'ad-live' : 'ad-mint'}><i />{status}</b>}
            {openChapter && <ChevronRightIcon size={15} />}
          </button>
          {item.book >= 0 && !openChapter && <button className="ad-bookmark" onClick={() => bookmark(item)}
            title={marked ? 'Remove from saved' : 'Save verse'} aria-pressed={marked}
            aria-label={(marked ? 'Unsave ' : 'Save ') + item.range}><BookmarkIcon size={17} /></button>}
        </div>
      })}
      {!rows.length && <div className="ad-no-rows">{searching ?
        'No matches. Try “John 3:16” or a shorter phrase.' : 'Select the bookmark beside a verse to save it here.'}</div>}
    </div>
    <div className="ad-footer">
      {searching ? <span><kbd>↑ ↓</kbd> choose &nbsp; <kbd>Enter</kbd> prepare</span> :
        browsing ? <span><kbd>Shift</kbd> + click to select a range</span> : <span>Select a reading to prepare it</span>}
      {distinct && <button className="ad-mint ad-to-ready" title={ready.range} onClick={() => goTo(ready)}>Jump to ready</button>}
      {live && live.book >= 0 && <button onClick={() => goTo(live)}><PresentationIcon size={15} />Jump to live</button>}
    </div>
  </Panel>
}

