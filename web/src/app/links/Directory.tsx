'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, Check, Copy, Search } from '@/components/icons';
import BrandMark from '../live/[slug]/components/BrandMark';
import type { SiteLink } from './catalogue';

const categories = ['Site', 'Guide', 'Blog', 'Account', 'Preview', 'Draft', 'Redirect'] as const;

function useLatestPages() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    const timer = window.setInterval(refresh, process.env.NODE_ENV === 'development' ? 4000 : 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router]);
}

function CopyLink({ href }: { href: string }) {
  const [result, setResult] = useState('');
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(''), 2000);
    return () => window.clearTimeout(timer);
  }, [result]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(href, location.origin).href);
      setResult('Copied');
    } catch {
      setResult('Select the address to copy it');
    }
  }
  return <button className="links-copy" type="button" onClick={copy} aria-label={'Copy link to ' + href}>
    {result === 'Copied' ? <Check size={18} /> : <Copy size={18} />}
    <span role="status">{result}</span>
  </button>;
}

export function Directory({ links }: { links: SiteLink[] }) {
  useLatestPages();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [timeZone, setTimeZone] = useState('UTC');
  useEffect(() => setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone });
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone });
  const terms = query.trim().toLowerCase().split(/\s+/);
  const visible = links.filter(link => {
    if (category !== 'All' && link.category !== category) return false;
    const text = [link.title, link.href, link.category, link.detail].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  return (
    <main className="links-page">
      <Link className="links-brand" href="/" prefetch={false}><BrandMark />Trilorah</Link>
      <header>
        <h1>Site links</h1>
        <p>Recently edited pages move to the top automatically.</p>
      </header>
      <div className="links-tools">
        <label className="links-search">
          <Search size={19} />
          <input type="search" aria-label="Search pages" placeholder="Search by name or address" value={query}
            onChange={event => setQuery(event.target.value)} autoComplete="off" />
        </label>
        <select aria-label="Filter by type" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="All">All types</option>
          {categories.filter(kind => kind === category || links.some(link => link.category === kind)).map(kind =>
            <option key={kind}>{kind}</option>)}
        </select>
      </div>
      <div className="links-columns">
        <span role="status">{visible.length} {visible.length === 1 ? 'link' : 'links'}</span>
        <span>Type</span>
        <span>Updated <ArrowDown size={13} /></span>
      </div>
      <ol>
        {visible.map(link => (
          <li key={link.href}>
            <a href={link.href}>
              <span className="links-address">
                <strong>{link.title}</strong>
                <code>{link.href}</code>
                {link.detail && <small>{link.href === '/live/preview' ? 'Preview for ' : 'Choose a service for '}{link.detail}</small>}
              </span>
              <span className="links-kind">{link.category}</span>
              <time dateTime={new Date(link.updated).toISOString()}>{date.format(link.updated)} <span>{time.format(link.updated)}</span></time>
            </a>
            <CopyLink href={link.href} />
          </li>
        ))}
      </ol>
      {!visible.length && <div className="links-empty">
        <p>No matching links.</p>
        <button type="button" onClick={() => { setCategory('All'); setQuery(''); }}>Show all links</button>
      </div>}
    </main>
  );
}
