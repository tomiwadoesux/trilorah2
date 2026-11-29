'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { SiteNav } from '@/components/SiteNav';
import { ArrowRight, ChevronRight, Search, X } from '@/components/icons';
import { useHeroTheme } from '../hero/useHeroTheme';
import { Cover, PostCard } from './cards';
import { KINDS, TOPICS, formatDate, isKind, isTopic, kindLabel, topicLabel, type BlogKind, type BlogPost, type BlogTopic } from './posts';
import { samplePosts } from './samplePosts';

type KindFilter = BlogKind | 'all';

/** Every word typed has to appear somewhere in the post's words or labels. */
function matchesQuery(post: BlogPost, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = [post.title, post.description, kindLabel(post.kind), post.series?.name ?? '', ...post.topics.map(topicLabel)].join(' ').toLowerCase();
  return words.every((word) => haystack.includes(word));
}

/** The /blog list. `posts` comes from content.ts on the server: published posts only. */
export function BlogLanding({ posts: publishedPosts }: { posts: BlogPost[] }) {
  const { theme, toggleTheme } = useHeroTheme();
  const [kind, setKind] = useState<KindFilter>('all');
  const [topic, setTopic] = useState<BlogTopic | null>(null);
  const [query, setQuery] = useState('');
  const [sample, setSample] = useState(false);
  const [emptyPreview, setEmptyPreview] = useState(false);
  const [ready, setReady] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // Filters live in the address, so a filtered list can be shared or bookmarked.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const kindParam = params.get('kind');
    const topicParam = params.get('topic');
    if (isKind(kindParam)) setKind(kindParam);
    if (isTopic(topicParam)) setTopic(topicParam);
    setQuery(params.get('q') ?? '');
    setSample(process.env.NODE_ENV !== 'production' && params.has('sample'));
    // Development only: ?empty shows the page as the live site does before the first post.
    setEmptyPreview(process.env.NODE_ENV !== 'production' && params.has('empty'));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams(window.location.search);
    const set = (key: string, value: string | null) => (value ? params.set(key, value) : params.delete(key));
    set('kind', kind === 'all' ? null : kind);
    set('topic', topic);
    set('q', query.trim() || null);
    const search = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}`);
  }, [kind, topic, query, ready]);

  // ⌘K / Ctrl+K jumps to search from anywhere on the page.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const sorted = useMemo(() => {
    const source = emptyPreview ? [] : sample ? samplePosts : publishedPosts;
    return [...source].sort((a, b) => b.date.localeCompare(a.date));
  }, [emptyPreview, sample, publishedPosts]);
  const featured = sorted.find((post) => post.featured) ?? sorted[0];
  const filtering = kind !== 'all' || topic !== null || query.trim() !== '';
  const matches = sorted.filter((post) => (kind === 'all' || post.kind === kind) && (!topic || post.topics.includes(topic)) && matchesQuery(post, query));
  // The hero already shows the lead post; it rejoins the grid once someone filters.
  const grid = filtering ? matches : matches.filter((post) => post !== featured);

  const topicCounts = useMemo(() => {
    const counts = new Map<BlogTopic, number>();
    for (const post of sorted) {
      if (kind !== 'all' && post.kind !== kind) continue;
      for (const id of post.topics) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [sorted, kind]);

  function clearFilters() {
    setKind('all');
    setTopic(null);
    setQuery('');
  }

  return (
    <div className="home-page hero-page hero-landing-page blog-page" data-theme={theme}>
      <a className="home-skip" href="#main">Skip to content</a>
      <SiteNav theme={theme} onToggleTheme={toggleTheme} />
      <main id="main" className="blog-main">
        <header className="blog-container blog-topbar">
          <BlogTitle count={sorted.length} />
        </header>

        <section className="blog-container blog-hero" aria-label={featured ? 'Latest post' : 'Blog'}>
          {featured ? <FeaturedPost post={featured} linked={!sample} /> : <EmptyHero />}
        </section>

        {/* Search and filters sit under the lead post, above the rest. Nothing to filter, no row. */}
        {sorted.length > 0 && (
          <div className="blog-container blog-toolbar">
            <SearchBox inputRef={searchRef} query={query} onChange={setQuery} />
            <FilterRow posts={sorted} kind={kind} topic={topic} topicCounts={topicCounts} ready={ready} onKind={setKind} onTopic={setTopic} />
          </div>
        )}

        <p className="blog-visually-hidden" aria-live="polite">{ready && filtering ? `${matches.length} ${matches.length === 1 ? 'post' : 'posts'}` : ''}</p>

        <section className="blog-container blog-list" aria-label="Posts">
          {sample && <p className="blog-sample-note">Sample posts from the drafts in docs/content-launch. Development only, none of these are published.</p>}
          {!sorted.length ? (
            <p className="blog-list-empty">Posts will show up here as they’re published.</p>
          ) : filtering && !matches.length ? (
            <NoMatches query={query.trim()} onClear={clearFilters} />
          ) : grid.length > 0 && (
            <div className="blog-grid">{grid.map((post) => <PostCard key={post.slug} post={post} linked={!sample} />)}</div>
          )}
        </section>
      </main>
    </div>
  );
}

/** The lead post: its picture on the left; date, title, summary, the opening lines and the way in on the right. */
function FeaturedPost({ post, linked }: { post: BlogPost; linked: boolean }) {
  // The kind sits in the meta row beside the words, so the picture carries no label.
  const cover = <Cover post={post} seed={post.slug} sizes="(max-width: 960px) 100vw, 720px" priority />;
  return (
    <>
      <div className="blog-hero-copy">
        <div className="blog-hero-meta">
          <span className="blog-hero-kind">{kindLabel(post.kind)}</span>
          <span><time dateTime={post.date}>{formatDate(post.date)}</time>{post.readMinutes ? <> · {post.readMinutes} min read</> : null}{post.draft && <span className="blog-card-draft"> · Draft</span>}</span>
        </div>
        <h2 className="blog-hero-title">{post.title}</h2>
        <p className="blog-hero-desc">{post.description}</p>
        {post.excerpt && <p className="blog-hero-excerpt">{post.excerpt}</p>}
        {linked
          ? <Link href={`/blog/${post.slug}`} className="blog-hero-action">Read the post <ArrowRight size={15} aria-hidden="true" /></Link>
          : <span className="blog-hero-action" aria-disabled="true">Read the post <ArrowRight size={15} aria-hidden="true" /></span>}
      </div>
      {linked ? <Link href={`/blog/${post.slug}`} className="blog-hero-media" tabIndex={-1} aria-hidden="true">{cover}</Link> : <div className="blog-hero-media">{cover}</div>}
    </>
  );
}

function EmptyHero() {
  return (
    <>
      <div className="blog-hero-copy">
        <h2 className="blog-hero-title">Nothing published yet.</h2>
        <p className="blog-hero-desc">The first posts are with the editor. (That’s also us.) Until they’re out, the guides cover setup to Sunday.</p>
        <Link href="/guide" className="blog-hero-action">Open the guides <ArrowRight size={15} aria-hidden="true" /></Link>
      </div>
      <div className="blog-hero-media"><Cover seed="trilorah-blog" sizes="(max-width: 960px) 100vw, 720px" /></div>
    </>
  );
}

/** How many pills show before Topics, counting All. */
const SHOWN_PILLS = 3;

/**
 * All and the kinds with the most posts, then Topics. Topics opens to the right, in the
 * row: the other kinds, then every topic. A kind or topic with no posts never shows.
 */
function FilterRow({ posts, kind, topic, topicCounts, ready, onKind, onTopic }: {
  posts: BlogPost[];
  kind: KindFilter;
  topic: BlogTopic | null;
  topicCounts: Map<BlogTopic, number>;
  ready: boolean;
  onKind: (kind: KindFilter) => void;
  onTopic: (topic: BlogTopic | null) => void;
}) {
  // Closing is a phase of its own, so the pills can slide back in before they unmount.
  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  const open = phase === 'open';
  const closeTimer = useRef<number | undefined>(undefined);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const show = () => {
    window.clearTimeout(closeTimer.current);
    setPhase('open');
  };
  const close = () => {
    window.clearTimeout(closeTimer.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPhase('closed');
      return;
    }
    setPhase('closing');
    closeTimer.current = window.setTimeout(() => setPhase('closed'), 160);
  };
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  // Kinds in use, the busiest first (ties keep the usual order).
  const kinds = useMemo(() => {
    const counts = new Map<BlogKind, number>();
    for (const post of posts) counts.set(post.kind, (counts.get(post.kind) ?? 0) + 1);
    return KINDS.filter((item) => counts.has(item.id)).sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
  }, [posts]);
  const shownKinds = kinds.slice(0, SHOWN_PILLS - 1);
  const moreKinds = kinds.slice(SHOWN_PILLS - 1);
  // A chosen topic stays even when the chosen kind has none of it, so it can be cleared.
  const topics = TOPICS.filter((item) => (topicCounts.get(item.id) ?? 0) > 0 || item.id === topic);
  const hiddenKind = moreKinds.find((item) => item.id === kind);

  // A link that arrives with a topic, or a kind kept behind Topics, opens the row.
  useEffect(() => {
    if (ready && (topic || hiddenKind)) setPhase('open');
    // Only on arrival: after that the row stays as the reader leaves it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // On a phone the row is a swipeable strip: opening slides Topics to the start, so what it opened is in view.
  useEffect(() => {
    const button = buttonRef.current;
    const strip = button?.parentElement;
    if (!open || !button || !strip || strip.scrollWidth <= strip.clientWidth) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    strip.scrollTo({ left: button.offsetLeft - parseFloat(getComputedStyle(strip).paddingLeft), behavior: still ? 'auto' : 'smooth' });
  }, [open]);

  const closedLabel = topic ? topicLabel(topic) : hiddenKind ? hiddenKind.label : 'Topics';
  let order = 0;

  return (
    <div
      className="blog-filters"
      role="group"
      aria-label="Filter posts"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        close();
        buttonRef.current?.focus();
      }}
    >
      <button type="button" className="blog-chip" aria-pressed={kind === 'all'} onClick={() => onKind('all')}>All</button>
      {shownKinds.map((item) => (
        <button key={item.id} type="button" className="blog-chip" aria-pressed={kind === item.id} title={item.blurb} onClick={() => onKind(item.id)}>{item.label}</button>
      ))}
      {(moreKinds.length > 0 || topics.length > 0) && (
        <button
          ref={buttonRef}
          type="button"
          className="blog-chip blog-more-button"
          aria-expanded={open}
          data-active={!open && (topic !== null || hiddenKind !== undefined) ? '' : undefined}
          onClick={() => (open ? close() : show())}
        >
          {open ? 'Topics' : closedLabel}
          <ChevronRight size={13} aria-hidden="true" />
        </button>
      )}
      {phase !== 'closed' && (
        <>
          {moreKinds.map((item) => (
            <button key={item.id} type="button" className="blog-chip blog-more-item" data-closing={phase === 'closing' ? '' : undefined} style={{ '--i': order++ } as CSSProperties} aria-pressed={kind === item.id} title={item.blurb} onClick={() => onKind(kind === item.id ? 'all' : item.id)}>{item.label}</button>
          ))}
          {moreKinds.length > 0 && topics.length > 0 && <span className="blog-more-rule blog-more-item" data-closing={phase === 'closing' ? '' : undefined} style={{ '--i': order++ } as CSSProperties} aria-hidden="true" />}
          {topics.map((item) => (
            <button key={item.id} type="button" className="blog-chip blog-more-item" data-closing={phase === 'closing' ? '' : undefined} style={{ '--i': order++ } as CSSProperties} aria-pressed={topic === item.id} onClick={() => onTopic(topic === item.id ? null : item.id)}>{item.label}</button>
          ))}
        </>
      )}
    </div>
  );
}

function SearchBox({ inputRef, query, onChange }: { inputRef: RefObject<HTMLInputElement>; query: string; onChange: (query: string) => void }) {
  const [shortcut, setShortcut] = useState<string | null>(null);
  useEffect(() => {
    setShortcut(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K');
  }, []);

  return (
    <div className="blog-search">
      <Search size={15} aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        value={query}
        placeholder="Search posts"
        aria-label="Search posts"
        aria-keyshortcuts="Meta+K Control+K"
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Escape' && query) { event.preventDefault(); onChange(''); } }}
      />
      {query ? (
        <button type="button" className="blog-search-clear" aria-label="Clear search" onClick={() => { onChange(''); inputRef.current?.focus(); }}>
          <X size={13} aria-hidden="true" />
        </button>
      ) : shortcut && <kbd className="blog-search-kbd" aria-hidden="true">{shortcut}</kbd>}
    </div>
  );
}

function NoMatches({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="blog-no-match">
      <h2>{query ? <>Nothing matches “{query}”.</> : 'No posts here yet.'}</h2>
      <p>{query ? 'Try fewer words, or a different topic.' : 'Nothing has been filed under this one so far.'}</p>
      <button type="button" className="blog-hero-action" onClick={onClear}>Clear filters</button>
    </div>
  );
}

/** The page title: a big "B" and a smaller "log", over a green bar as wide as the word, a yellow piece, an ink piece underlining the post count, and a grey one.
 *  "Trilorah" is for screen readers, so it reads "Trilorah Blog". */
function BlogTitle({ count }: { count: number }) {
  return (
    <div className="blog-title-library">
      <h1 className="blog-title">
        <span className="blog-title-brand">Trilorah </span>
        <span className="blog-title-initial">B</span>log
      </h1>
      <span className="blog-title-count" aria-label={`${count} ${count === 1 ? 'post' : 'posts'}`}>{String(count).padStart(2, '0')}</span>
      {/* Green under the word, yellow, ink under the count, grey. */}
      <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
    </div>
  );
}
