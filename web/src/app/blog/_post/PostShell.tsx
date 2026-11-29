'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { SiteNav } from '@/components/SiteNav';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Clock, Copy, Link as LinkIcon } from '@/components/icons';
import { useHeroTheme } from '../../hero/useHeroTheme';
import { PostCard } from '../cards';
import { formatDate, kindHref, kindLabel, topicHref, topicLabel, type BlogPost } from '../posts';
import type { PostHeading } from '../content';
import { SITE_URL } from '../site';
import { ReadingRail } from './ReadingRail';

const DEFAULT_CTA = {
  title: 'Try it at your next rehearsal.',
  text: 'Trilorah runs on Mac and Windows. Put a short service through it before anyone is watching.',
  label: 'Download Trilorah',
  href: '/download',
};

/**
 * Everything around a post's words: the site nav and theme, the header (read
 * time · Blog / kind, title, summary, date, authors, buttons), the contents
 * rail on wide screens, and the end (series, topics, copy link, closing card,
 * keep reading). The words themselves arrive as `children`, rendered on the
 * server from the MDX file.
 */
export function PostShell({ post, headings, series, related, relatedLinked = true, markdown, children }: { post: BlogPost; headings: PostHeading[]; series: BlogPost[]; related: BlogPost[]; relatedLinked?: boolean; markdown?: string; children: ReactNode }) {
  const { theme, toggleTheme } = useHeroTheme();
  const cta = post.cta === false ? null : post.cta ?? DEFAULT_CTA;
  const updated = post.updated && post.updated !== post.date ? post.updated : null;

  return (
    <div className="home-page hero-page hero-landing-page blog-page post-page" data-theme={theme}>
      <a className="home-skip" href="#main">Skip to content</a>
      <SiteNav theme={theme} onToggleTheme={toggleTheme} />
      <main id="main" className="post-main">
        <article className="post">
          <header className="post-col post-head">
            {/* The filing line: where this lives, and when. One mono eyebrow. */}
            <p className="post-eyebrow">
              <nav aria-label="Breadcrumb" className="post-crumbs">
                <Link href="/blog">Blog</Link>
                <span aria-hidden="true">/</span>
                <Link href={kindHref(post.kind)}>{kindLabel(post.kind)}</Link>
              </nav>
              <span aria-hidden="true">·</span>
              <time dateTime={post.date}>{formatDate(post.date, 'long')}</time>
              {updated && <> <span aria-hidden="true">·</span> Updated <time dateTime={updated}>{formatDate(updated, 'long')}</time></>}
            </p>
            <h1 className="post-title">{post.title}</h1>
            <p className="post-dek">{post.description}</p>
            {/* One balanced row ends the header: people on the left, utilities on the right. */}
            <div className="post-byline">
              {post.authors?.length ? (
                <div className="post-authors">
                  {post.authors.map((author) => (
                    <span key={author.name} className="post-author">
                      {author.avatar
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={author.avatar} alt="" className="post-avatar" />
                        : <span className="post-avatar" aria-hidden="true">{author.name.slice(0, 1)}</span>}
                      <span className="post-author-name">{author.name}</span>
                      {author.role && <span className="post-author-role">{author.role}</span>}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="post-utilities">
                {post.readMinutes ? <span className="post-stamp-item"><Clock size={15} aria-hidden="true" />{post.readMinutes} minute read</span> : null}
                <CopyLink label="Copy URL" />
                {post.reviewed && <span className="post-stamp-item">Checked against Trilorah {post.reviewed}</span>}
              </div>
            </div>
            {post.actions?.length ? (
              <div className="post-actions">
                {post.actions.map((action, index) => (
                  <Link key={action.href} href={action.href} className={index === 0 ? 'post-button post-button-primary' : 'post-button'}>{action.label}{index === 0 && <ArrowRight size={15} aria-hidden="true" />}</Link>
                ))}
              </div>
            ) : null}
          </header>

          {post.draft && <p className="post-col post-draft">Draft. Shown in development only; the live site leaves it out.</p>}

          <div id="post-body" className="post-col post-body">{children}</div>

          <footer className="post-col post-end">
            {series.length > 1 && post.series && <SeriesNav post={post} series={series} />}
            <div className="post-end-row">
              <ul className="post-end-topics" aria-label="Topics">
                {post.topics.map((topic) => <li key={topic}><Link href={topicHref(topic)}>{topicLabel(topic)}</Link></li>)}
              </ul>
              <CopyLink />
            </div>
            <AiTools post={post} markdown={markdown} />
            {cta && (
              <aside className="post-cta" aria-label="Next step">
                <h2>{cta.title}</h2>
                {cta.text && <p>{cta.text}</p>}
                <Link href={cta.href} className="post-button post-button-primary">{cta.label} <ArrowRight size={15} aria-hidden="true" /></Link>
              </aside>
            )}
          </footer>
        </article>

        <ReadingRail headings={headings} title={post.title} bodyId="post-body" />

        {related.length > 0 && (
          <section className="blog-container post-related" aria-labelledby="post-related-title">
            <h2 id="post-related-title">Keep reading</h2>
            <div className="blog-grid">{related.map((other) => <PostCard key={other.slug} post={other} linked={relatedLinked} heading="h3" />)}</div>
          </section>
        )}
      </main>
    </div>
  );
}

function SeriesNav({ post, series }: { post: BlogPost; series: BlogPost[] }) {
  const index = series.findIndex((part) => part.slug === post.slug);
  const previous = series[index - 1];
  const next = series[index + 1];
  return (
    <nav className="post-series" aria-label={`Series: ${post.series!.name}`}>
      <p className="post-series-label">Part {post.series!.part} of {post.series!.of} · {post.series!.name}</p>
      <ol>
        {series.map((part) => (
          <li key={part.slug} aria-current={part.slug === post.slug ? 'page' : undefined}>
            {part.slug === post.slug ? <span>{part.title}</span> : <Link href={`/blog/${part.slug}`}>{part.title}</Link>}
          </li>
        ))}
      </ol>
      <div className="post-series-steps">
        {previous ? <Link href={`/blog/${previous.slug}`} className="post-button"><ArrowLeft size={15} aria-hidden="true" /> Previous</Link> : <span />}
        {next && <Link href={`/blog/${next.slug}`} className="post-button">Next: {next.title} <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
    </nav>
  );
}

function CopyLink({ label = 'Copy link' }: { label?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <button type="button" className="post-copy-link" onClick={() => { void navigator.clipboard?.writeText(window.location.href.split('#')[0]).then(() => setCopied(true)); }}>
      {copied ? <Check size={14} aria-hidden="true" /> : <LinkIcon size={14} aria-hidden="true" />}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  );
}

/**
 * Hands the post to a reader's own AI, the question already typed, or copies
 * the whole post as Markdown for pasting anywhere.
 */
function AiTools({ post, markdown }: { post: BlogPost; markdown?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const url = `${SITE_URL}/blog/${post.slug}`;
  const prompt = encodeURIComponent(`Read ${url} — “${post.title}” from the Trilorah blog — and answer my questions about it.`);
  return (
    <div className="post-ai" role="group" aria-label="Take this post with you">
      <span className="post-ai-label">Ask about this post</span>
      <a href={`https://chatgpt.com/?q=${prompt}`} target="_blank" rel="noreferrer">Ask ChatGPT <ArrowUpRight size={13} aria-hidden="true" /></a>
      <a href={`https://claude.ai/new?q=${prompt}`} target="_blank" rel="noreferrer">Ask Claude <ArrowUpRight size={13} aria-hidden="true" /></a>
      {markdown && (
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(markdown).then(() => setCopied(true)); }}>
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy as Markdown'}</span>
        </button>
      )}
    </div>
  );
}
