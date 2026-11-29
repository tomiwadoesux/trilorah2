'use client';

/* eslint-disable @next/next/no-img-element -- post images are authored files of any size; next/image needs dimensions up front. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { X } from '@/components/icons';
import { widthClass, type BlockWidth } from './widths';


/** An image that opens full screen on click. Esc or a click closes it. */
function ZoomImage({ src, alt = '', zoom = true }: { src: string; alt?: string; zoom?: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const image = <img src={src} alt={alt} loading="lazy" decoding="async" />;
  if (!zoom) return <span className="post-media">{image}</span>;
  return (
    <>
      <button type="button" className="post-media post-zoom" aria-label={alt ? `Enlarge image: ${alt}` : 'Enlarge image'} onClick={() => dialogRef.current?.showModal()}>
        {image}
      </button>
      <dialog ref={dialogRef} className="post-lightbox" aria-label={alt || 'Image'} onClick={() => dialogRef.current?.close()}>
        <img src={src} alt={alt} />
        <button type="button" className="post-lightbox-close" aria-label="Close"><X size={16} aria-hidden="true" /></button>
      </dialog>
    </>
  );
}

function Caption({ children }: { children?: ReactNode }) {
  return children ? <figcaption>{children}</figcaption> : null;
}

/** <Figure src="/blog/x.webp" alt="…" caption="…" width="wide" />. Screenshots, diagrams, photos. */
export function Figure({ src, alt = '', caption, width = 'wide', zoom = true }: { src: string; alt?: string; caption?: ReactNode; width?: BlockWidth; zoom?: boolean }) {
  return (
    <figure className={`post-figure ${widthClass(width)}`}>
      <ZoomImage src={src} alt={alt} zoom={zoom} />
      <Caption>{caption}</Caption>
    </figure>
  );
}

/** A plain Markdown image: ![alt](/src "optional caption"). Sits at the text width. */
export function MarkdownImage({ src, alt, title }: { src?: string; alt?: string; title?: string }) {
  if (!src) return null;
  return <Figure src={src} alt={alt} caption={title} width="text" />;
}

/** <Video src="/blog/x.mp4" poster="/blog/x.webp" caption="…" />. autoPlay plays muted and looping, unless the reader asked for less motion. */
export function Video({ src, poster, caption, width = 'wide', autoPlay = false, loop, captions }: { src: string; poster?: string; caption?: ReactNode; width?: BlockWidth; autoPlay?: boolean; loop?: boolean; captions?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!autoPlay || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.play().catch(() => { /* The controls are still there. */ });
  }, [autoPlay]);
  return (
    <figure className={`post-figure ${widthClass(width)}`}>
      <span className="post-media">
        <video ref={ref} src={src} poster={poster} controls playsInline muted={autoPlay} loop={loop ?? autoPlay} preload="metadata">
          {captions && <track kind="captions" src={captions} srcLang="en" label="English" default />}
        </video>
      </span>
      <Caption>{caption}</Caption>
    </figure>
  );
}

/** <Audio src="/blog/x.m4a" title="…" caption="…" />. A sermon excerpt, a sound check. */
export function Audio({ src, title, caption }: { src: string; title?: string; caption?: ReactNode }) {
  return (
    <figure className="post-figure post-w-text post-audio">
      <div className="post-audio-card">
        {title && <span className="post-audio-title">{title}</span>}
        <audio src={src} controls preload="metadata" />
      </div>
      <Caption>{caption}</Caption>
    </figure>
  );
}

/** <Embed src="https://www.youtube-nocookie.com/embed/…" title="…" />. Loads only when scrolled near. */
export function Embed({ src, title, ratio = '16 / 9', caption, width = 'wide' }: { src: string; title: string; ratio?: string; caption?: ReactNode; width?: BlockWidth }) {
  return (
    <figure className={`post-figure ${widthClass(width)}`}>
      <span className="post-media post-embed" style={{ aspectRatio: ratio }}>
        <iframe src={src} title={title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </span>
      <Caption>{caption}</Caption>
    </figure>
  );
}

type RowImage = { src: string; alt?: string; label?: string };

/** <FigureRow images={[{ src, alt, label: 'Before' }, { src, alt, label: 'After' }]} />. Side by side, up to three. */
export function FigureRow({ images, caption, width = 'wider' }: { images: RowImage[]; caption?: ReactNode; width?: BlockWidth }) {
  return (
    <figure className={`post-figure ${widthClass(width)}`}>
      <div className="post-row" style={{ ['--cols' as string]: Math.min(images.length, 3) }}>
        {images.map((image) => (
          <div key={image.src} className="post-row-item">
            {image.label && <span className="post-row-label">{image.label}</span>}
            <ZoomImage src={image.src} alt={image.alt} />
          </div>
        ))}
      </div>
      <Caption>{caption}</Caption>
    </figure>
  );
}

/** <Gallery images={[…]} />. Edge to edge on a tinted band, scrolled sideways. */
export function Gallery({ images, caption }: { images: RowImage[]; caption?: ReactNode }) {
  return (
    <figure className="post-figure post-w-full post-gallery">
      <div className="post-gallery-track" tabIndex={0} role="region" aria-label="Gallery. Scroll sideways for more.">
        {images.map((image) => (
          <div key={image.src} className="post-gallery-item">
            <ZoomImage src={image.src} alt={image.alt} />
            {image.label && <span className="post-gallery-label">{image.label}</span>}
          </div>
        ))}
      </div>
      <Caption>{caption}</Caption>
    </figure>
  );
}

/** <TabbedFigure tabs={[{ label: 'Preview', src, alt }, …]} />. One picture at a time, switched by tabs under it. */
export function TabbedFigure({ tabs, caption, width = 'wide' }: { tabs: RowImage[]; caption?: ReactNode; width?: BlockWidth }) {
  const [index, setIndex] = useState(0);
  const id = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const current = tabs[index];

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    setIndex(next);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <figure className={`post-figure ${widthClass(width)}`}>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${index}`}>
        <ZoomImage key={current.src} src={current.src} alt={current.alt} />
      </div>
      <div className="post-tabs" role="tablist" ref={listRef} onKeyDown={onKeyDown}>
        {tabs.map((tab, tabIndex) => (
          <button key={tab.src} type="button" role="tab" id={`${id}-tab-${tabIndex}`} aria-selected={tabIndex === index} aria-controls={`${id}-panel`} tabIndex={tabIndex === index ? 0 : -1} onClick={() => setIndex(tabIndex)}>
            {tab.label ?? `View ${tabIndex + 1}`}
          </button>
        ))}
      </div>
      <Caption>{caption}</Caption>
    </figure>
  );
}
