import { useLibraryNavigation } from '../../stores/libraryNavigation';
import { isEmptyPreview } from '../emptyPreviewMode';
import { importAndSavePresentation, preparePresentation, presentationImageSrc, relinkPresentation, type ImportedPresentation } from '../../lib/presentationImport';
import { operatorRunStore } from '../../stores/operatorRunStore';
import { useProjector, type LiveItem } from './projector';
import { SlidesPreview } from './SlidesPreview';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BACKDROP_BY_CONTENT, Button, ImportIcon, PencilIcon, PresentationIcon, SearchField, SegmentedControl, SlideThumb, SparkleIcon, TrashIcon, cx, surface, toneClass } from '../../ui';
import { FlightPopup } from './songs/FlightPopup';
import { LibraryToolbar } from './LibraryToolbar';
import { LibraryBrowser, LibraryPane, LibrarySearch, useLibrarySelection } from './library';
import { EmptyMark } from './emptyArt';
import { PresentationEmptyArt } from './PresentationEmptyArt';
import { useDrag } from './drag';
import { deckPage, type DeckPageSpec } from './deckPage';
import { readTriLocal, TRI_DECKS_KEY, TRI_DECKS_EVENT } from '../../lib/triClient';

// Imported decks become available once all images are ready. The shelf uses
// thumbnails, while the preview and projector use the full-resolution files.

interface Deck {
  /** The file's own name. Not retitled on import: the operator recognises
      the deck by whatever it was called on the stick it arrived on. */
  paths?: string[];
  thumbnailPaths?: string[];
  slideTexts?: string[];
  title: string;
  pages: number;
  /**
   * How many pages have been rendered to images so far. Reaches `pages` when
   * the import finishes; 0 for a deck that has only just been dropped.
   */
  rendered: number;
  /**
   * What the OCR pass lifted off the slides — the quiet line under the name,
   * where a song card puts its artist. It is the right thing to put there
   * for the same reason the artist is: it settles ties. Two files called
   * "Sunday" are told apart by what is written inside them, not by their
   * names, and the operator is looking for the one about the building fund.
   *
   * Empty until OCR has run, which is after the pages exist.
   */
  excerpt: string;
  /**
   * A few words off the front of the deck, drawn over the wash while there
   * is no picture. The same trick the song card plays with its lyrics: the
   * placeholder shows the WORDS of the thing so the card is already useful
   * to someone scanning for a deck, instead of a grey rectangle with a name
   * under it.
   */
  sample: string[];
  spec: DeckPageSpec;
}

const DECK_SEED: Deck[] = [
  {
    title: 'Sunday Bulletin — 31 Aug',
    pages: 12,
    rendered: 12,
    excerpt: 'welcome · notices · offering · closing',
    sample: ['Welcome to', 'Grace Chapel'],
    spec: {
      title: 'Welcome to Grace Chapel',
      subtitle: 'Sunday 31 August · 9:30 and 11:15',
      sections: [
        { heading: 'This Morning', bullets: ['Welcome and call to worship', 'Songs of praise', 'The reading', 'The message'] },
        { heading: 'Notices', bullets: ['Church picnic — Saturday 12pm', 'Midweek prayer moves to Thursday', 'New members class begins'] },
        { heading: 'Giving', bullets: ['Online at gracechapel.org/give', 'By transfer — details on the card', 'Thank you for your faithfulness'] },
      ],
    },
  },
  {
    title: 'Missions Update August',
    pages: 24,
    rendered: 24,
    excerpt: 'partners in east africa · water project · what your giving did',
    sample: ['Missions Update', 'August 2026'],
    spec: {
      title: 'Missions Update',
      subtitle: 'What your giving did this year',
      sections: [
        { heading: 'Our Partners', bullets: ['Four families, three countries', 'Two church plants under way', 'Medical clinic reopened in March'] },
        { heading: 'The Water Project', bullets: ['Nine wells drilled', 'Two thousand people served', 'Maintenance training completed'] },
        { heading: 'How to Pray', bullets: ['For safety on the northern road', 'For the new believers class', 'For rest for the Okonkwo family'] },
      ],
    },
  },
  {
    title: 'Youth Camp 2026',
    pages: 31,
    rendered: 31,
    excerpt: 'dates, cost, packing list, consent forms due 12 sept',
    sample: ['Youth Camp', '2026'],
    spec: {
      title: 'Youth Camp 2026',
      subtitle: 'Ages 12–17 · 20–24 October',
      sections: [
        { heading: 'The Week', bullets: ['Four nights at Pine Ridge', 'Morning teaching, afternoon sport', 'Evening worship and small groups'] },
        { heading: 'What to Bring', bullets: ['Sleeping bag and pillow', 'Warm layers — it gets cold', 'Bible, notebook, pen', 'No phones after lights out'] },
        { heading: 'Sign Up', bullets: ['Consent forms due 12 September', 'Cost £145, bursaries available', 'Speak to Dami or Ruth'] },
      ],
    },
  },
  {
    /*
     * The case the whole card design turns on: page one is rendered and the
     * other thirty-three are still converting. The picture is real, the
     * pager reaches one page, and the line under the name counts. Nothing
     * about this card is waiting on the rest of the file.
     */
    title: 'Guest Speaker — Dr Adeyemi',
    pages: 34,
    rendered: 1,
    excerpt: '',
    sample: ['The Kingdom', 'and the City'],
    spec: {
      title: 'The Kingdom and the City',
      subtitle: 'Dr Folake Adeyemi · guest series',
      sections: [
        { heading: 'Where We Are Going', bullets: ['The city in Genesis', 'The city in the prophets', 'The city in Revelation'] },
        { heading: 'Three Questions', bullets: ['What is a city for?', 'Who is it for?', 'What does the church owe it?'] },
        { heading: 'This Week', bullets: ['Read Jeremiah 29', 'Notes at the welcome desk', 'Q and A after the service'] },
      ],
    },
  },
  {
    title: 'Church Vision 2026',
    pages: 18,
    rendered: 18,
    excerpt: 'three priorities · the building · what we are asking of you',
    sample: ['Vision 2026'],
    spec: {
      title: 'Vision 2026',
      subtitle: 'Where we believe God is taking us',
      sections: [
        { heading: 'Three Priorities', bullets: ['Deeper roots in the word', 'Wider doors to the neighbourhood', 'Stronger hands for the next lot'] },
        { heading: 'The Building', bullets: ['Roof works finish in November', 'The hall reopens for midweek', 'Accessible entrance at last'] },
      ],
    },
  },
  {
    /* Dropped seconds ago. No picture at all yet — this is the card the
       placeholder exists for, and it is still worth putting on the grid. */
    title: 'Baptism Class Week 3',
    pages: 9,
    rendered: 0,
    excerpt: '',
    sample: ['Baptism Class', 'Week 3 — Buried and Raised'],
    spec: {
      title: 'Buried and Raised',
      subtitle: 'Baptism class · week three of four',
      sections: [
        { heading: 'What Baptism Says', bullets: ['Union with his death', 'Union with his rising', 'A public word, not a private one'] },
        { heading: 'On the Day', bullets: ['Arrive at 9:00', 'Bring a towel and a change', 'Your testimony — two minutes'] },
      ],
    },
  },
  {
    title: 'Tithes and Offering',
    pages: 6,
    rendered: 6,
    excerpt: 'giving details, qr code, gift aid',
    sample: ['Tithes and', 'Offering'],
    spec: {
      title: 'Tithes and Offering',
      subtitle: 'Every gift, every week, goes further than you see',
      sections: [
        { heading: 'Ways to Give', bullets: ['Scan the code on the screen', 'Standing order — forms at the desk', 'Cash in the baskets as they pass'] },
        { heading: 'Gift Aid', bullets: ['Adds 25p to every pound', 'One form covers every gift', 'Ask Tunde in the office'] },
      ],
    },
  },
  {
    title: 'Christmas Carol Service',
    pages: 21,
    rendered: 21,
    excerpt: 'nine lessons · carol order · candle safety',
    sample: ['Nine Lessons', 'and Carols'],
    spec: {
      title: 'Nine Lessons and Carols',
      subtitle: 'Christmas Eve · 6pm and 11pm',
      sections: [
        { heading: 'The Order', bullets: ['Once in Royal David’s City', 'The first lesson — Genesis 3', 'O Come All Ye Faithful'] },
        { heading: 'Candles', bullets: ['Lit from the front, row by row', 'Hold upright, drip guard on', 'Stewards in every aisle'] },
      ],
    },
  },
  {
    title: 'Welcome and Announcements',
    pages: 8,
    rendered: 8,
    excerpt: 'standing weekly deck — edit the dates before use',
    sample: ['Good morning', 'and welcome'],
    spec: {
      title: 'Good Morning and Welcome',
      subtitle: 'Standing deck — update the dates each week',
      sections: [
        { heading: 'If You Are New', bullets: ['Coffee at the back after', 'The welcome desk is by the door', 'Kids church leaves after the songs'] },
        { heading: 'This Week', bullets: ['Prayer meeting — Wednesday 7pm', 'Men’s breakfast — Saturday 8am', 'Sunday next — communion'] },
      ],
    },
  },
];

interface QuickSlideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (deck: Deck, replacement?: ImportedPresentation) => void | Promise<void>;
  /** A quick slide being edited: its words fill the fields, and Save replaces it. */
  editing?: Deck | null;
}

function QuickSlideModal({ isOpen, onClose, onCreate, editing = null }: QuickSlideModalProps) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [align, setAlign] = useState<'left' | 'center' | 'right'>('center');
  const [saving, setSaving] = useState(false);
  const [candidate, setCandidate] = useState<ImportedPresentation>();
  const [page, setPage] = useState(0);
  const [progress, setProgress] = useState('');
  const pending = useRef<ImportedPresentation | undefined>(undefined);
  const active = useRef(false);
  const discard = () => {
    const deck = pending.current;
    pending.current = undefined;
    if (deck) void window.api?.deletePresentation({ id: deck.id, slides: deck.slides }).catch(() => {});
  };
  useEffect(() => {
    active.current = isOpen;
    return () => { active.current = false; discard(); };
  }, [isOpen]);
  const replaceFile = async () => {
    setSaving(true);
    setError(null);
    setProgress('Preparing slides…');
    try {
      const deck = await preparePresentation(window.api, setProgress);
      if (deck) {
        discard();
        pending.current = deck;
        if (!active.current) { discard(); return; }
        setCandidate(deck);
        setPage(0);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not read this file.');
    } finally {
      setSaving(false);
      setProgress('');
    }
  };
  const [error, setError] = useState<string | null>(null);
  const nameOnly = !!editing && (!!editing.paths || editing.pages > 1);

  const titleRef = useRef<HTMLInputElement>(null);
  /* Each open starts clean, or on the slide being edited. */
  useEffect(() => {
    if (!isOpen) { discard(); setCandidate(undefined); return; }
    setTitle(nameOnly ? editing!.title : editing?.spec.title ?? '');
    setError(null);
    setSubtitle(editing?.spec.subtitle ?? '');
    setBodyText(editing?.spec.sections.flatMap((section) => section.bullets).join('\n') ?? '');
    setAlign('center');
    /* The caret goes to the title once the box has landed. */
    const t = setTimeout(() => titleRef.current?.focus(), 380);
    return () => clearTimeout(t);
  }, [isOpen]);

  const handleCreate = async () => {
    if (!title.trim() || saving) return;
    const bullets = bodyText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const newDeck: Deck = nameOnly ? {
      ...editing!,
      title: title.trim(),
      spec: { ...editing!.spec, title: editing!.paths ? editing!.spec.title : title.trim() },
    } : {
      title: title.trim(),
      pages: 1,
      rendered: 1,
      excerpt: subtitle.trim() || 'quick presentation slide',
      sample: [title.trim(), subtitle.trim()].filter(Boolean),
      spec: {
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        sections: bullets.length > 0 ? [{ heading: '', bullets }] : [],
      },
    };

    setSaving(true);
    setError(null);
    // Closing the library while the save is in flight must not remove files
    // that are becoming part of the persisted deck.
    pending.current = undefined;
    try {
      await onCreate(newDeck, candidate);
      onClose();
    } catch (error) {
      pending.current = candidate;
      if (!active.current) discard();
      setError(error instanceof Error ? error.message : 'Could not save this slide. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const input =
    'tri-rounded-control w-full border-0 bg-[rgb(0_0_0_/_0.20)] px-3.5 text-[length:var(--tri-control-size)] text-[var(--tri-ink)] placeholder:text-[rgb(229_243_242_/_0.34)] focus:outline-none focus:shadow-[inset_0_0_0_var(--tri-border)_rgb(var(--tri-go-2)_/_0.45)]';

  /* The brand's own opening, fields and buttons — see songs/FlightPopup. */
  return (
    <FlightPopup
      open={isOpen}
      size={{ w: 520, h: 500 }}
      label={nameOnly ? 'edit presentation' : editing ? 'edit slide' : 'quick slide'}
      guideArea="quickslide"
      onRequestClose={() => { if (!saving) onClose(); }}
      header={
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight text-[var(--tri-ink)]">{nameOnly ? 'edit presentation' : editing ? 'edit slide' : 'quick slide'}</h2>
          <p className="mt-1 text-[length:var(--tri-size-xs)] leading-relaxed text-[rgb(229_243_242_/_0.5)]">
            {nameOnly ? editing?.paths ? 'Rename the deck or choose a revised file. Queued slides keep their page numbers. Check the order before saving.' : 'change the presentation name. all pages are kept.' : 'a title, a line under it, and a few points. it joins your decks as a one-page slide.'}
          </p>
        </div>
      }
      footer={
        <footer className="flex shrink-0 justify-end px-6 pb-5">
          <Button guideId="slides-save" label={progress || (saving ? 'saving…' : candidate ? 'save replacement' : nameOnly ? 'save presentation' : editing ? 'save slide' : 'create slide')} tone="go" icon={<SparkleIcon size={12} />} disabled={!title.trim() || saving} onClick={() => void handleCreate()} />
        </footer>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 pb-4 pt-4">
        <input ref={titleRef} data-guide="slides-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="title — welcome to church" aria-label="slide title" className={cx(input, 'h-[var(--tri-field-h)] shrink-0')} />
        {editing?.paths && <div className="flex items-center gap-3">
          <Button guideId="slides-replace" label="replace file" icon={<ImportIcon size={13} />} disabled={saving} onClick={() => void replaceFile()} />
          <span className="min-w-0 truncate text-xs text-[var(--tri-ink-muted)]">{candidate?.title ?? 'PowerPoint, ODP or PDF'}</span>
        </div>}
        {candidate && <div className="flex flex-col items-center gap-2">
          <img className="h-36 w-full rounded-md bg-black object-contain" src={presentationImageSrc(candidate.slides[page])} alt={`Replacement slide ${page + 1}`} />
          <div className="flex items-center gap-3 text-xs">
            <Button label="previous" disabled={page === 0} onClick={() => setPage(p => p - 1)} />
            <span role="status">{page + 1} of {candidate.slides.length}</span>
            <Button label="next" disabled={page >= candidate.slides.length - 1} onClick={() => setPage(p => p + 1)} />
          </div>
        </div>}
        {!nameOnly && <>
        <input data-guide="slides-subtitle" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="line under it (optional) — sunday service · 10:00" aria-label="subtitle" className={cx(input, 'h-[var(--tri-field-h)] shrink-0')} />
        <SegmentedControl
          guideId="slides-align"
          label="alignment"
          size="sm"
          options={[
            { id: 'left', label: 'left' },
            { id: 'center', label: 'centre' },
            { id: 'right', label: 'right' },
          ]}
          value={align}
          onChange={setAlign}
        />
        <textarea
          data-guide="slides-points"
          value={bodyText}
          onChange={(e) => setBodyText(e.target.value)}
          placeholder="points or notes, one per line (optional)"
          aria-label="points"
          className={cx(input, 'min-h-[88px] flex-1 resize-none py-3 leading-[1.55]')}
        />
        </>}
        {error && <p role="alert" className="text-sm text-[var(--tri-ink)]">{error}</p>}
      </div>
    </FlightPopup>
  );
}

const DECKS = DECK_SEED.map((deck, i) => ({ ...deck, id: `deck-${i}`, seed: i }));
type LoadedDeck = (typeof DECKS)[number];
const HIDDEN_DECKS_KEY = 'trilorah_hidden_presentation_decks';

export function SlidesBrowser() {
  const drag = useDrag();
  const projector = useProjector();
  const [query, setQuery] = useState('');
  const [importNote, setImportNote] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [editingDeck, setEditingDeck] = useState<LoadedDeck | null>(null);
  const [customDecks, setCustomDecks] = useState<LoadedDeck[]>(() => {
    try {
      const raw = localStorage.getItem('trilorah_custom_presentation_decks');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [importedDecks, setImportedDecks] = useState<LoadedDeck[]>([]);
  const [hiddenDecks, setHiddenDecks] = useState<string[]>(() => readTriLocal(HIDDEN_DECKS_KEY, []));
  useEffect(() => {
    const reload = () => setCustomDecks(readTriLocal<LoadedDeck[]>(TRI_DECKS_KEY, []));
    window.addEventListener(TRI_DECKS_EVENT, reload);
    return () => window.removeEventListener(TRI_DECKS_EVENT, reload);
  }, []);
  useEffect(() => {
    const reload = () => { void window.api?.loadPresentations().then(items => setImportedDecks([...items].reverse().map(d => ({
      id: d.id, title: d.title, paths: d.slides, pages: d.slides.length, rendered: d.slides.length,
      thumbnailPaths: d.thumbnailPaths, slideTexts: d.slideTexts,
      seed: 0, excerpt: '', sample: [], spec: { title: d.title, sections: [] },
    })))).catch(() => setImportNote('Could not load presentations. Try reopening Slides.')); };
    reload();
    window.addEventListener('presentations-updated', reload);
    return () => window.removeEventListener('presentations-updated', reload);
  }, []);
  const allDecks = useMemo(() => [...importedDecks, ...customDecks, ...(isEmptyPreview ? [] : DECKS.filter(deck => !hiddenDecks.includes(deck.id) && !customDecks.some(custom => custom.id === deck.id)))], [importedDecks, customDecks, hiddenDecks]);

  const handleCreateQuickDeck = async (deck: Deck, replacement?: ImportedPresentation) => {
    if (editingDeck && importedDecks.some(item => item.id === editingDeck.id)) {
      if (!window.api?.loadPresentations || !window.api?.savePresentations) throw new Error('Editing this presentation needs the desktop app.');
      const current = await window.api.loadPresentations();
      const previous = current.find(item => item.id === editingDeck.id);
      if (!previous) throw new Error('This deck is no longer in the library.');
      const run = operatorRunStore.getSnapshot();
      const revisedRun = replacement ? relinkPresentation(run, previous.slides, replacement) : run;
      const revised = { ...(replacement || previous), id: previous.id, title: deck.title };
      const result = await window.api.savePresentations(current.map(item => item.id === editingDeck.id ? revised : item));
      if (!result?.success) throw new Error(result?.error || 'Could not save this presentation.');
      if (replacement) {
        try {
          operatorRunStore.update(current => current === run ? revisedRun : relinkPresentation(current, previous.slides, replacement));
        } catch {
          // The service changed during the save. Preserve its old image files.
          setImportNote('The new deck is saved. The service changed during import. Check its queued slides before going live.');
          window.dispatchEvent(new Event('presentations-updated'));
          return;
        }
        const at = previous.slides.indexOf(projector.preview?.path);
        if (at >= 0) {
          const i = Math.min(at, revised.slides.length - 1);
          projector.stage({ source: 'presentation', id: `${previous.id}:${i}`, label: `${deck.title} — slide ${i + 1}`,
            title: deck.title, path: revised.slides[i], deckId: previous.id, deckIndex: i, deckPaths: revised.slides, mediaKind: 'photo', origin: 'operator' });
        }
        // A live output may still need every page of the previous version.
        if (!previous.slides.includes(projector.live?.path)) {
          void window.api.deletePresentation({ id: previous.id, slides: previous.slides }).catch(() => {});
        }
      }
      window.dispatchEvent(new Event('presentations-updated'));
      return;
    }
    const loaded: LoadedDeck = {
      ...deck,
      id: editingDeck?.id ?? `custom-deck-${Date.now()}`,
      seed: editingDeck?.seed ?? Math.floor(Math.random() * 100),
    };
    const updated = customDecks.some(item => item.id === loaded.id)
      ? customDecks.map(item => item.id === loaded.id ? loaded : item)
      : [loaded, ...customDecks];
    localStorage.setItem(TRI_DECKS_KEY, JSON.stringify(updated));
    setCustomDecks(updated);
    window.dispatchEvent(new Event('trilorah-library-changed'));
  };

  /* Off the shelf. An imported deck's page images are the app's own copies,
     so they go with it; a quick slide is only a line in local storage. */
  const removeDeck = async (deck: LoadedDeck) => {
    if (importedDecks.some(item => item.id === deck.id)) {
      try {
        const remaining = ((await window.api?.loadPresentations()) ?? []).filter((d: { id: string }) => d.id !== deck.id);
        const saved = await window.api?.savePresentations(remaining);
        if (!saved?.success) throw new Error(saved?.error || 'Could not save the presentation library.');
        window.dispatchEvent(new Event('presentations-updated'));
        const deleted = await window.api?.deletePresentation({ id: deck.id, slides: deck.paths });
        if (!deleted?.success) throw new Error(deleted?.error || 'Could not delete that presentation.');
      } catch (error) {
        setImportNote(error instanceof Error ? error.message : 'Could not delete that presentation.');
        return;
      }
      return;
    }
    try {
      if (DECKS.some(item => item.id === deck.id)) {
        const hidden = [...new Set([...hiddenDecks, deck.id])];
        localStorage.setItem(HIDDEN_DECKS_KEY, JSON.stringify(hidden));
        setHiddenDecks(hidden);
      }
      const updated = customDecks.filter(item => item.id !== deck.id);
      localStorage.setItem(TRI_DECKS_KEY, JSON.stringify(updated));
      setCustomDecks(updated);
    } catch {
      setImportNote('Could not save this deletion. Try again.');
      return;
    }
    window.dispatchEvent(new Event('trilorah-library-changed'));
  };

  /* Which page each card is showing, once paged off its first. Sparse and
     keyed by deck, exactly as the songs grid keeps its verses: filter the
     grid and come back, and the card is where it was left. */
  const [pageAt, setPageAt] = useState<Record<string, number>>({});
  const [previewDeckId, setPreviewDeckId] = useState<string | null>(null);
  useEffect(() => {
    const item = projector.preview;
    if (item?.deckId && item.deckIndex != null) {
      setPreviewDeckId(item.deckId);
      setPageAt(current => ({ ...current, [item.deckId!]: item.deckIndex! }));
    }
  }, [projector.preview]);
  const request = useLibraryNavigation(state => state.request);
  useEffect(() => {
    const item=request?.item;
    if (item?.source !== 'presentation' || !item.path) return;
    const deck=allDecks.find(deck=>deck.paths?.includes(item.path!));
    if (!deck?.paths) return;
    const page=deck.paths.indexOf(item.path);
    setQuery(''); setPageAt(current=>({...current,[deck.id]:page}));
    projector.stage({source:'presentation',id:`${deck.id}:${page}`,label:item.label,path:item.path,deckId:deck.id,deckIndex:page,deckPaths:deck.paths,title:deck.title,mediaKind:'photo',origin:'operator'});
    useLibraryNavigation.getState().consume();
  }, [request,allDecks]);
  const pageOf = (deck: LoadedDeck) => Math.min(pageAt[deck.id] ?? 0, Math.max(0, deck.rendered - 1));
  const itemOf = (deck: LoadedDeck, at: number): LiveItem => {
    const paths = deck.paths ?? Array.from({ length: deck.rendered }, (_, index) => deckPage(deck.seed, index, deck.spec));
    return { source: 'presentation', id: `${deck.id}:${at}`, label: `${deck.title} — slide ${at + 1}`,
      path: paths[at], deckPaths: paths, deckIndex: at, deckId: deck.id, title: deck.title, mediaKind: 'photo', origin: 'operator' };
  };
  const previewPage = (deck: LoadedDeck, at: number) => {
    if (at < 0 || at >= deck.rendered) return;
    setPreviewDeckId(deck.id);
    setPageAt(current => ({ ...current, [deck.id]: at }));
    projector.stage(itemOf(deck, at));
  };
  const stepPage = (deck: LoadedDeck, delta: -1 | 1) => {
    const next = Math.min(deck.rendered - 1, Math.max(0, pageOf(deck) + delta));
    if (next < 0 || next === pageOf(deck)) return;
    if (deck.id === previewDeckId) previewPage(deck, next);
    else setPageAt(current => ({ ...current, [deck.id]: next }));
  };

  const searchRow = useRef<HTMLDivElement>(null);
  const importSlides = () => {
    if (importing) return;
    setImporting(true);
    setImportNote('Preparing slides…');
    void importAndSavePresentation(window.api, setImportNote).then(deck => {
      if (deck) setQuery('');
      setImportNote(deck ? `Imported ${deck.slides.length} ${deck.slides.length === 1 ? 'slide' : 'slides'}. Select the deck to preview it before going live.` : null);
    }).catch(error => setImportNote(error instanceof Error ? error.message : 'Import failed. Try another file.'))
      .finally(() => setImporting(false));
  };

  const needle = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      allDecks.filter((d) => {
        if (needle === '') return true;
        const hay = [
          d.title,
          ...(d.slideTexts ?? []),
          d.excerpt,
          ...d.sample,
          d.spec.title,
          d.spec.subtitle ?? '',
          ...d.spec.sections.flatMap((s) => [s.heading, ...s.bullets]),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(needle);
      }),
    [needle, allDecks],
  );

  const sel = useLibrarySelection({
    items: matches,
    source: 'presentation',
    idOf: (d) => `${d.id}:${pageOf(d)}`,
    labelOf: (d) => `${d.title} — slide ${pageOf(d) + 1}`,
    contentOf: d => itemOf(d, pageOf(d)),
    onPreviewChange: d => setPreviewDeckId(d.id),
    selectFirst: false,
  });
  // Keep the inspected deck while search narrows the shelf. Looking for the
  // next deck must not silently replace the slide already being previewed.
  const previewDeck = allDecks.find(deck => deck.id === previewDeckId) ?? null;
  const previewPageAt = previewDeck ? pageOf(previewDeck) : 0;
  const previewSrc = previewDeck?.rendered ? (previewDeck.paths
    ? presentationImageSrc(previewDeck.paths[previewPageAt])
    : deckPage(previewDeck.seed, previewPageAt, previewDeck.spec)) : undefined;

  return (
    <>
      <QuickSlideModal
        isOpen={quickModalOpen}
        editing={editingDeck}
        onClose={() => { setQuickModalOpen(false); setEditingDeck(null); }}
        onCreate={handleCreateQuickDeck}
      />
      <LibraryBrowser
        searchInset="var(--tri-card-gap)"
        gap={16}
        search={importNote ? <span role="status" className="text-[length:var(--tri-size-xs)] text-[var(--tri-ink-muted)]">{importNote}</span> : null}
        dock={
          <LibraryToolbar
            label="presentations"
            search={<div ref={searchRow} className="flex min-w-0">
              <LibrarySearch disabled={allDecks.length === 0}>
                <SearchField guideId="slides-search" operatorSearch value={query} onChange={setQuery}
                  ariaLabel="Search slides" placeholder="Start typing to search" />
              </LibrarySearch>
            </div>}
            actions={[
              {
                id: 'import',
                label: window.api?.importPresentation ? 'import slides — pptx, ppt, odp or pdf' : 'importing slides needs the desktop app',
                text: 'import slides',
                icon: <ImportIcon size={13} />,
                disabled: importing || !window.api?.importPresentation,
                onClick: importSlides,
              },
              {
                id: 'quick',
                label: 'quick slide — a title, a line under it, and where they sit',
                text: 'quick slide',
                icon: <PresentationIcon size={13} />,
                onClick: () => setQuickModalOpen(true),
              },
            ]}
          />
        }
      >
        <div className="slides-workspace"><div className="slides-workspace__panes">
        <LibraryPane header={false}>
          {matches.length === 0 ? (
            <EmptyMark w={220} h={220} plain art={<PresentationEmptyArt />}
              line={allDecks.length === 0 ? 'no presentations yet' : 'nothing matches'}
              hint={allDecks.length === 0 ? 'import a deck or create your first slide' : 'try a different deck name or a line from a slide'}
              below={<div className="mt-4 flex gap-2">
                {allDecks.length === 0 ? <>
                  {window.api?.importPresentation && <Button guideId="slides-import-empty" label="import slides" disabled={importing} icon={<ImportIcon size={14} />} onClick={importSlides} />}
                  <Button guideId="slides-quick-empty" label="quick slide" tone="go" icon={<PresentationIcon size={14} />} onClick={() => setQuickModalOpen(true)} />
                </> : <Button guideId="slides-clear-search" label="clear search" onClick={() => setQuery('')} />}
              </div>}
            />
          ) : (
            <div ref={sel.listRef}>
              <div
                className="slides-deck-grid"
              >
              {matches.map((deck, i) => {
                const at = pageOf(deck);
                const ready = deck.rendered > 0;
                const live = sel.isLive(i);
                const selected = previewDeckId === deck.id;
                const preview = ready ? (deck.paths ? presentationImageSrc(deck.thumbnailPaths?.[at] || deck.paths[at]) : deckPage(deck.seed, at, deck.spec)) : undefined;
                return (
                  <div
                    key={deck.id}
                    className="group/card relative pb-3 transition-transform duration-150 ease-out hover:-translate-y-[2px]"
                    style={{ boxShadow: 'inset 0 -1px 0 rgb(255 255 255 / 0.08)' }}
                  >
                    <SlideThumb
                      guideId={`slides-deck-${deck.id}`}
                      index={i}
                      label={deck.title}
                      dragProps={drag.bind(() => ({
                        source: 'presentation' as const,
                        label: `${deck.title} — slide ${at + 1}`,
                        preview,
                        path: deck.paths?.[at] ?? preview,
                        mediaKind: 'photo',
                      }))}
                      /* The real first page the moment there is one. Until
                         then the wash carries the words off the front of the
                         deck, as the song card carries its verse. */
                      preview={preview}
                      fitSlide={!!deck.paths}
                      stanzas={ready ? undefined : [deck.sample]}
                      backdropStyle={BACKDROP_BY_CONTENT.presentation}
                      /* Only what exists can be paged to. A count of 34 over
                         a deck with one rendered page would put the operator
                         on an arrow that does nothing. */
                      pager={
                        deck.rendered > 1
                          ? {
                              at,
                              count: deck.rendered,
                              onStep: (delta) => stepPage(deck, delta),
                            }
                          : undefined
                      }
                      /* The count, held on the picture, for a card that has
                         no pager to hold it: this is a real file of a known
                         length whose pages are on their way. */
                      badge={ready ? undefined : `${deck.pages} slides`}
                      showCaption={false}
                      selected={selected}
                      live={live}
                      onSelect={() => { if (ready) sel.setPreview(i); }}
                      onSend={() => { if (ready) { setPreviewDeckId(deck.id); sel.send(i); } }}
                    />

                    <div className="mt-2 flex items-center justify-between gap-2 px-0.5" title={deck.title}>
                      <p
                        className={cx(
                          'min-w-0 truncate text-[length:var(--tri-size-sm)] font-semibold leading-[1.25] transition-colors',
                          live
                            ? 'text-[var(--tri-accent-yellow)]'
                            : selected
                              ? 'text-[var(--tri-ink)]'
                              : 'text-[rgb(229_243_242_/_0.86)] group-hover/card:text-[var(--tri-ink)]',
                        )}
                      >
                        {deck.title}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5" onPointerDown={event => event.stopPropagation()}>
                        <button type="button" data-guide={`slides-edit-${deck.id}`} title={`edit ${deck.title}`} aria-label={`edit ${deck.title}`}
                          className={cx(surface({ shape: 'control', interactive: true }), toneClass(), 'grid size-7 place-items-center')}
                          onClick={event => { event.stopPropagation(); setEditingDeck(deck); setQuickModalOpen(true); }}>
                          <PencilIcon size={12} />
                        </button>
                        <button type="button" data-guide={`slides-delete-${deck.id}`} title={`delete ${deck.title}`} aria-label={`delete ${deck.title}`}
                          className={cx(surface({ tone: 'danger', shape: 'control', interactive: true }), toneClass('danger'), 'grid size-7 place-items-center')}
                          onClick={event => { event.stopPropagation(); void removeDeck(deck); }}>
                          <TrashIcon size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </LibraryPane>
      <SlidesPreview deck={previewDeck} src={previewSrc} page={previewPageAt} onPage={at => { if (previewDeck) previewPage(previewDeck, at); }} />
      </div></div>
    </LibraryBrowser>
  </>
);
}
