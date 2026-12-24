import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CloseIcon } from '../../../ui'
import { books, type Chapter, type Library } from './readings'

export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="ad-dialog" aria-labelledby="ad-dialog-title"
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div>
      <header><h2 id="ad-dialog-title">{title}</h2>
        <button className="ad-quiet" onClick={close} aria-label="Close dialog"><CloseIcon size={19} /></button>
      </header>
      {children}
    </div>
  </dialog>
}

const groups = [
  ['Ready', [
    ['Search by reference or phrase', 'Type or /'],
    ['Choose a result', '↑  ↓'],
    ['Prepare selection', 'Enter'],
    ['Previous or next in Ready', '←  →'],
    ['Select a range', 'Shift + click'],
    ['Enlarge Ready', 'Hold Space'],
    ['Dismiss or remove from Ready', 'Esc'],
  ]],
  ['Live', [
    ['Send Ready once', 'Shift + Enter'],
    ['Next live slide', '++ or =='],
    ['Previous live slide', '−−'],
    ['Clear or restore text', 'Space twice'],
    ['Undo last live change', 'Ctrl + Z or ⌘ Z'],
    ['Show shortcuts', '?'],
  ]],
] as const

export function ShortcutGuide() {
  return <>
    <p>Live steps from what’s on screen. Ready stays put until you send it or Live reaches that exact slide.</p>
    <div className="ad-keymap">
      {groups.map(([title, rows]) => <section key={title}>
        <h3 className={title === 'Live' ? 'ad-live' : 'ad-mint'}>{title}</h3>
        {rows.map(([label, key]) => <div key={label}><span>{label}</span><kbd>{key}</kbd></div>)}
      </section>)}
    </div>
    <p>Tap twice within 350 ms. Holding a key won’t repeat an action. While typing, undo edits your search and live shortcuts are off.</p>
  </>
}

export function ChapterPicker({ library, at, choose }: { library: Library; at: Chapter; choose: (ch: Chapter) => void }) {
  const [book, setBook] = useState(at.book)
  return <div className="ad-picker">
    <div>{books.map((label, i) => <button key={i} aria-pressed={book === i} onClick={() => setBook(i)}>{label}</button>)}</div>
    <section>
      <h3>{books[book]}</h3>
      <div key={book}>{library.data[at.version][book].map((verses, i) => verses &&
        <button key={i} aria-pressed={book === at.book && at.chapter === i} onClick={() => choose({ ...at, book, chapter: i })}>{i}</button>)}</div>
    </section>
  </div>
}

