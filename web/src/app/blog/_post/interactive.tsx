'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Check, Copy } from '@/components/icons';
import { widthClass, type BlockWidth } from './widths';

function useCopy() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = (text: string | undefined) => {
    if (!text) return;
    void navigator.clipboard?.writeText(text.trimEnd()).then(() => setCopied(true));
  };
  return { copied, copy };
}

function CopyButton({ copied, onCopy, label = 'Copy' }: { copied: boolean; onCopy: () => void; label?: string }) {
  return (
    <button type="button" className="post-copy" onClick={onCopy} aria-label={copied ? 'Copied' : label}>
      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
    </button>
  );
}

/** Fenced code blocks (```), with the language from the fence and a copy button. */
export function CodeBlock(props: ComponentProps<'pre'>) {
  const ref = useRef<HTMLPreElement>(null);
  const [language, setLanguage] = useState<string | null>(null);
  const { copied, copy } = useCopy();
  useEffect(() => {
    const match = /language-([\w-]+)/.exec(ref.current?.querySelector('code')?.className ?? '');
    setLanguage(match ? match[1] : null);
  }, []);
  return (
    <div className="post-code">
      {language && <span className="post-code-lang">{language}</span>}
      <CopyButton copied={copied} onCopy={() => copy(ref.current?.innerText)} label="Copy code" />
      <pre ref={ref} {...props} />
    </div>
  );
}

/** <Command>curl -fsSL https://…</Command>. One line to paste into a terminal. */
export function Command({ children, prompt = '$' }: { children: ReactNode; prompt?: string }) {
  const ref = useRef<HTMLElement>(null);
  const { copied, copy } = useCopy();
  return (
    <div className="post-command">
      <span className="post-command-prompt" aria-hidden="true">{prompt}</span>
      <code ref={ref}>{children}</code>
      <CopyButton copied={copied} onCopy={() => copy(ref.current?.innerText)} label="Copy command" />
    </div>
  );
}

/** <Checklist title="Before the service" items={['…', '…']} />. Ticks stay on this page only. */
export function Checklist({ items, title }: { items: string[]; title?: string }) {
  const [done, setDone] = useState<boolean[]>(() => items.map(() => false));
  const id = useId();
  const count = done.filter(Boolean).length;
  return (
    <div className="post-checklist" role="group" aria-labelledby={title ? `${id}-title` : undefined}>
      <div className="post-checklist-head">
        {title && <span id={`${id}-title`} className="post-checklist-title">{title}</span>}
        <span className="post-checklist-count" aria-live="polite">{count === items.length ? 'All ready' : `${count} of ${items.length} ready`}</span>
      </div>
      <ul>
        {items.map((item, index) => (
          <li key={item}>
            <label>
              <input type="checkbox" checked={done[index]} onChange={() => setDone((current) => current.map((value, i) => (i === index ? !value : value)))} />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Bar = { label: string; value: number; highlight?: boolean; note?: string };
type Dataset = { label: string; bars: Bar[]; unit?: string; max?: number };

/**
 * <BarChart title="…" datasets={[{ label: 'Words', unit: '%', bars: [{ label: 'Trilorah', value: 92, highlight: true }, …] }]} />.
 * More than one dataset adds tabs under the chart. Numbers need a source in the caption.
 */
export function BarChart({ title, datasets, caption, width = 'text' }: { title?: string; datasets: Dataset[]; caption?: ReactNode; width?: BlockWidth }) {
  const [index, setIndex] = useState(0);
  const data = datasets[index];
  const max = data.max ?? Math.max(...data.bars.map((bar) => bar.value), 1);
  const format = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)}${data.unit ?? ''}`;
  return (
    <figure className={`post-figure post-chart ${widthClass(width)}`}>
      <div className="post-chart-card">
        {title && <p className="post-chart-title">{title}</p>}
        <ul className="post-chart-bars" aria-label={`${title ? `${title}, ` : ''}${data.label}`}>
          {data.bars.map((bar) => (
            <li key={bar.label} className={bar.highlight ? 'is-highlight' : undefined}>
              <span className="post-chart-label">{bar.label}{bar.note && <small>{bar.note}</small>}</span>
              <span className="post-chart-track" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, (bar.value / max) * 100))}%` }} /></span>
              <span className="post-chart-value">{format(bar.value)}</span>
            </li>
          ))}
        </ul>
      </div>
      {datasets.length > 1 && (
        <div className="post-tabs" role="group" aria-label="Show">
          {datasets.map((set, i) => (
            <button key={set.label} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>{set.label}</button>
          ))}
        </div>
      )}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
