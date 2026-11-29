/**
 * Blocks that need no browser code, rendered on the server: headings with
 * section links, links, tables, quotes, scripture, callouts, steps, inline
 * keys and control names, collapsible answers, guide and download cards, data
 * tables, and internal notes.
 */
import Link from 'next/link';
import { Children, isValidElement, type ComponentProps, type ReactNode } from 'react';
import { ArrowRight, ChevronDown, Download as DownloadIcon } from '@/components/icons';
import { lessonById } from '../../guide/lessons';
import { slugify } from '../posts';
import { Figure, MarkdownImage } from './media';
import { widthClass, type BlockWidth } from './widths';

/** The plain text inside some React children, for heading ids. */
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

function Heading({ level, id, className, children, ...props }: ComponentProps<'h2'> & { level: 2 | 3 }) {
  const Tag = level === 2 ? 'h2' : 'h3';
  const anchor = id ?? slugify(textOf(children));
  return (
    <Tag id={anchor} className={className} {...props}>
      {children}
      {/* Footnote headings carry their own id and class; they get no section link. */}
      {!className && <a className="post-anchor" href={`#${anchor}`} aria-hidden="true" tabIndex={-1}>#</a>}
    </Tag>
  );
}

export const H2 = (props: ComponentProps<'h2'>) => <Heading level={2} {...props} />;
export const H3 = (props: ComponentProps<'h3'>) => <Heading level={3} {...props} />;

export function A({ href = '', children, ...props }: ComponentProps<'a'>) {
  if (href.startsWith('/')) return <Link href={href} {...props}>{children}</Link>;
  if (href.startsWith('#')) return <a href={href} {...props}>{children}</a>;
  return <a href={href} rel="noopener noreferrer" {...props}>{children}</a>;
}

/** Markdown wraps a lone image in a paragraph; a figure cannot sit inside one. */
export function P({ children, ...props }: ComponentProps<'p'>) {
  const only = Children.toArray(children);
  if (only.length === 1 && isValidElement(only[0]) && only[0].type === MarkdownImage) return <>{children}</>;
  return <p {...props}>{children}</p>;
}

/** Markdown tables scroll sideways on phones instead of squashing. */
export function Table(props: ComponentProps<'table'>) {
  return <div className="post-table-wrap"><table {...props} /></div>;
}

/** <PullQuote by="Name" role="Role, Church">The quote.</PullQuote>. Only real, approved words. */
export function PullQuote({ by, role, children }: { by?: string; role?: string; children: ReactNode }) {
  return (
    <figure className="post-pullquote">
      <blockquote>{children}</blockquote>
      {(by || role) && <figcaption>{by && <strong>{by}</strong>}{role && <span>{role}</span>}</figcaption>}
    </figure>
  );
}

type QuoteItem = { quote: string; by: string; role?: string; org?: string };

/** <Quotes items={[{ quote, by, role, org }]} />. Several voices in a grid, e.g. churches in a pilot. */
export function Quotes({ items, width = 'wider' }: { items: QuoteItem[]; width?: BlockWidth }) {
  return (
    <div className={`post-quotes ${widthClass(width)}`}>
      {items.map((item) => (
        <figure key={`${item.by}-${item.quote.slice(0, 16)}`} className="post-quote-card">
          {item.org && <p className="post-quote-org">{item.org}</p>}
          <blockquote>“{item.quote}”</blockquote>
          <figcaption><strong>{item.by}</strong>{item.role && <span>{item.role}</span>}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** <Scripture reference="Psalm 46:10" version="NKJV">Be still, and know that I am God.</Scripture>. Set like it is on the wall. */
export function Scripture({ reference, version, children }: { reference: string; version?: string; children: ReactNode }) {
  return (
    <figure className="post-scripture">
      <blockquote>{children}</blockquote>
      <figcaption><span>{reference}</span>{version && <span>{version}</span>}</figcaption>
    </figure>
  );
}

const CALLOUT_LABEL = { note: 'Note', tip: 'Tip', warning: 'Careful', sunday: 'Before Sunday' } as const;

/** <Callout type="tip" title="…">…</Callout>. note, tip, warning, or sunday for what to check before the service. */
export function Callout({ type = 'note', title, children }: { type?: keyof typeof CALLOUT_LABEL; title?: string; children: ReactNode }) {
  return (
    <aside className={`post-callout post-callout-${type}`} aria-label={title ?? CALLOUT_LABEL[type]}>
      <p className="post-callout-label">{title ?? CALLOUT_LABEL[type]}</p>
      <div className="post-callout-body">{children}</div>
    </aside>
  );
}

/** <Steps><Step title="…" image="/…" alt="…">…</Step>…</Steps>. Numbered, with an optional screenshot per step. */
export function Steps({ children }: { children: ReactNode }) {
  return <ol className="post-steps">{children}</ol>;
}

export function Step({ title, image, alt, children }: { title: ReactNode; image?: string; alt?: string; children?: ReactNode }) {
  return (
    <li className="post-step">
      <p className="post-step-title">{title}</p>
      {children && <div className="post-step-body">{children}</div>}
      {image && <Figure src={image} alt={alt} width="text" />}
    </li>
  );
}

/** <Kbd>⌘</Kbd><Kbd>K</Kbd>. A key to press. */
export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="post-kbd">{children}</kbd>;

/** <Control>Go live</Control>. The exact label on a button or menu in Trilorah. */
export const Control = ({ children }: { children: ReactNode }) => <span className="post-control">{children}</span>;

/** <Details summary="Question?">Answer.</Details>. Closed until opened; good for FAQs and edge cases. */
export function Details({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="post-details">
      <summary>{summary}<ChevronDown size={15} aria-hidden="true" /></summary>
      <div className="post-details-body">{children}</div>
    </details>
  );
}

/** <GuideLink task="audio.choose-input" />. A card to the matching lesson in /guide. Fails the build if the lesson is gone. */
export function GuideLink({ task, title }: { task: string; title?: string }) {
  const lesson = lessonById(task);
  if (!lesson) throw new Error(`GuideLink: no wired guide lesson called "${task}". Check docs/product-guide/product-map.json.`);
  return (
    <Link href={`/guide/${lesson.id}`} className="post-card-link">
      <span className="post-card-link-kind">Guide</span>
      <span className="post-card-link-title">{title ?? lesson.title}</span>
      <ArrowRight size={16} aria-hidden="true" />
    </Link>
  );
}

/** <Download href="/blog/files/x.tri" name="Sample service" size="2 MB" note="…" />. A file to take away. */
export function Download({ href, name, size, note }: { href: string; name: string; size?: string; note?: string }) {
  return (
    <a href={href} download className="post-card-link post-download">
      <DownloadIcon size={18} aria-hidden="true" />
      <span className="post-download-text">
        <span className="post-card-link-title">{name}</span>
        {(size || note) && <span className="post-download-note">{[size, note].filter(Boolean).join(' · ')}</span>}
      </span>
    </a>
  );
}

/** <DataTable columns={[…]} rows={[[…]]} highlight={1} />. A comparison where one column matters most. */
export function DataTable({ columns, rows, highlight, caption, width = 'text' }: { columns: string[]; rows: (string | number)[][]; highlight?: number; caption?: ReactNode; width?: BlockWidth }) {
  const mark = (index: number) => (index === highlight ? 'is-highlight' : undefined);
  return (
    <figure className={`post-figure ${widthClass(width)}`}>
      <div className="post-table-wrap">
        <table className="post-data-table">
          <thead><tr>{columns.map((column, index) => <th key={column} scope="col" className={mark(index)}>{column}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>{row.map((cell, index) => (index === 0 ? <th key={index} scope="row">{cell}</th> : <td key={index} className={mark(index)}>{cell}</td>))}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** <Internal>Release check: …</Internal>. Notes for us. Shown in development, gone from the live site. */
export function Internal({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === 'production') return null;
  return (
    <aside className="post-internal" aria-label="Internal note">
      <p className="post-internal-label">Internal note · not on the live site</p>
      <div>{children}</div>
    </aside>
  );
}
