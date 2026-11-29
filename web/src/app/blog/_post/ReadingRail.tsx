'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FocusEvent, type MouseEvent, type PointerEvent } from 'react';
import type { PostHeading } from '../content';

/**
 * The reading rail: one line per section, pinned to the right edge. A line is
 * as long as its section takes to read, the current one fills as you go, and
 * nothing is labelled until you ask. Hover shows the section and how far away
 * it is ("3 min more"), recounted every frame so it falls while you scroll.
 * Drag scrubs the page; a click glides to that point; Tab and Enter reach each
 * section from the keyboard.
 *
 * Per-frame work (fills, label, position) writes straight to the DOM through
 * refs, so scrolling never re-renders React.
 */

const WORDS_PER_MINUTE = 230;
/** A picture, video, chart or table takes roughly ten seconds to take in. */
const LOOK_WORDS = 40;
/** Where on screen "here" is: 30% down, where the eye settles while reading. */
const READING_LINE = 0.3;
/** Within this many minutes of a point, you are already there. */
const HERE = 0.35;

type Section = { id: string; label: string; words: number; start: number; end: number; t0: number; t1: number };

const countWords = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

function away(minutes: number) {
  if (Math.abs(minutes) < HERE) return 'You’re here';
  const rounded = Math.round(Math.abs(minutes));
  if (minutes > 0) return rounded < 1 ? 'Under a minute' : `${rounded} min more`;
  return rounded < 1 ? 'Just read' : `${rounded} min back`;
}

function left(minutes: number) {
  if (minutes < HERE) return 'The end';
  const rounded = Math.round(minutes);
  return rounded < 1 ? 'Under a minute left' : `${rounded} min left`;
}

/** Splits the post body at its ## headings and weighs each part by reading time. */
function measure(body: HTMLElement, headings: PostHeading[], title: string): Section[] {
  const labels = new Map(headings.map((heading) => [heading.id, heading.text]));
  const scrollY = window.scrollY;
  const top = (element: Element) => element.getBoundingClientRect().top + scrollY;
  const groups: { id: string; label: string; words: number; start: number }[] = [{ id: body.id, label: title, words: 0, start: top(body) }];

  for (const child of Array.from(body.children)) {
    if (child.tagName === 'H2' && labels.has(child.id)) {
      groups.push({ id: child.id, label: labels.get(child.id)!, words: 0, start: top(child) });
      continue;
    }
    const looks = child.querySelectorAll('img, video, iframe, table, .post-chart-card').length + (child.matches('img, video, iframe, table') ? 1 : 0);
    groups[groups.length - 1].words += countWords(child.textContent ?? '') + looks * LOOK_WORDS;
  }

  // A post that opens straight into a heading has no opening line of its own.
  if (groups.length > 1 && groups[0].words < 12) {
    groups[1].words += groups[0].words;
    groups[1].start = groups[0].start;
    groups.shift();
  }

  const total = Math.max(1, groups.reduce((sum, group) => sum + group.words, 0));
  const bodyEnd = top(body) + body.offsetHeight;
  let before = 0;
  return groups.map((group, index) => {
    const section = { ...group, end: groups[index + 1]?.start ?? bodyEnd, t0: before / total, t1: (before + group.words) / total };
    before += group.words;
    return section;
  });
}

export function ReadingRail({ headings, title, bodyId }: { headings: PostHeading[]; title: string; bodyId: string }) {
  const [sections, setSections] = useState<Section[]>([]);
  const railRef = useRef<HTMLElement>(null);
  const segmentRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const fillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const labelRef = useRef<HTMLDivElement>(null);
  const labelTitleRef = useRef<HTMLSpanElement>(null);
  const labelTimeRef = useRef<HTMLSpanElement>(null);
  const live = useRef({
    sections: [] as Section[],
    minutes: 0,
    pointerY: null as number | null,
    focused: null as number | null,
    dragging: false,
    moved: false,
    downY: 0,
    hovered: -1,
    current: -1,
    frame: 0,
  });

  // Measure once the words are on the page, and again whenever the body changes height (pictures loading, fonts, resizes).
  useEffect(() => {
    const body = document.getElementById(bodyId);
    if (!body) return;
    const run = () => {
      const next = measure(body, headings, title);
      live.current.sections = next;
      live.current.minutes = next.reduce((sum, section) => sum + section.words, 0) / WORDS_PER_MINUTE;
      setSections(next);
    };
    run();
    const observer = new ResizeObserver(() => run());
    observer.observe(body);
    return () => observer.disconnect();
  }, [bodyId, headings, title]);

  /** How far through the post the reader is, as a share of its reading time. */
  const readingFraction = useCallback(() => {
    const list = live.current.sections;
    if (!list.length) return 0;
    const bottom = document.documentElement.scrollHeight - window.innerHeight;
    if (window.scrollY >= bottom - 2) return 1;
    const line = window.scrollY + window.innerHeight * READING_LINE;
    if (line <= list[0].start) return 0;
    for (const section of list) {
      if (line < section.end) return section.t0 + ((line - section.start) / Math.max(1, section.end - section.start)) * (section.t1 - section.t0);
    }
    return 1;
  }, []);

  /** Which line sits under a point on the rail, and how far down that line. */
  const pointAt = useCallback((y: number) => {
    const rail = railRef.current;
    const list = live.current.sections;
    if (!rail || !list.length) return null;
    const railTop = rail.getBoundingClientRect().top;
    let best = 0;
    for (let index = 0; index < list.length; index += 1) {
      const box = segmentRefs.current[index]?.getBoundingClientRect();
      if (!box) continue;
      if (y >= box.top - railTop - 2) best = index;
    }
    const box = segmentRefs.current[best]?.getBoundingClientRect();
    const within = box ? Math.min(1, Math.max(0, (y - (box.top - railTop)) / Math.max(1, box.height))) : 0;
    const section = list[best];
    return { index: best, fraction: section.t0 + within * (section.t1 - section.t0) };
  }, []);

  /** The page position that puts a reading fraction on the reading line. */
  const scrollTarget = useCallback((fraction: number) => {
    const list = live.current.sections;
    const section = list.find((item) => fraction <= item.t1) ?? list[list.length - 1];
    const within = (fraction - section.t0) / Math.max(1e-6, section.t1 - section.t0);
    return section.start + within * (section.end - section.start) - window.innerHeight * READING_LINE;
  }, []);

  /** One frame: fills, the current line, and the label if it is showing. */
  const paint = useCallback(() => {
    const state = live.current;
    state.frame = 0;
    const now = readingFraction();

    state.sections.forEach((section, index) => {
      const share = now >= section.t1 ? 1 : now <= section.t0 ? 0 : (now - section.t0) / (section.t1 - section.t0);
      const fill = fillRefs.current[index];
      if (fill) fill.style.transform = `scaleY(${share})`;
      const segment = segmentRefs.current[index];
      if (segment) {
        const status = now >= section.t1 ? 'read' : now > section.t0 || index === 0 ? 'current' : 'ahead';
        if (segment.dataset.state !== status) segment.dataset.state = status;
        const hovered = index === state.hovered ? 'true' : 'false';
        if (segment.dataset.hovered !== hovered) segment.dataset.hovered = hovered;
      }
    });

    const currentIndex = Math.max(0, state.sections.findIndex((section) => now < section.t1 || section === state.sections[state.sections.length - 1]));
    if (currentIndex !== state.current) {
      segmentRefs.current.forEach((segment, index) => segment?.toggleAttribute('aria-current', index === currentIndex));
      state.current = currentIndex;
    }

    const label = labelRef.current;
    if (!label) return;
    let y: number | null = null;
    let text = '';
    let time = '';
    if (state.dragging && state.pointerY !== null) {
      const section = state.sections[currentIndex];
      y = state.pointerY;
      text = section?.label ?? '';
      time = left((1 - now) * state.minutes);
    } else if (state.pointerY !== null) {
      const point = pointAt(state.pointerY);
      if (point) {
        y = state.pointerY;
        text = state.sections[point.index].label;
        time = away((point.fraction - now) * state.minutes);
      }
    } else if (state.focused !== null) {
      const box = segmentRefs.current[state.focused]?.getBoundingClientRect();
      const railTop = railRef.current?.getBoundingClientRect().top ?? 0;
      const section = state.sections[state.focused];
      if (box && section) {
        y = box.top - railTop + box.height / 2;
        text = section.label;
        time = away((section.t0 - now) * state.minutes);
      }
    }

    if (y === null) {
      label.dataset.visible = 'false';
      return;
    }
    label.style.transform = `translate3d(0, ${Math.round(y)}px, 0)`;
    if (labelTitleRef.current && labelTitleRef.current.textContent !== text) labelTitleRef.current.textContent = text;
    if (labelTimeRef.current && labelTimeRef.current.textContent !== time) labelTimeRef.current.textContent = time;
    label.dataset.visible = 'true';
  }, [pointAt, readingFraction]);

  const schedule = useCallback(() => {
    if (!live.current.frame) live.current.frame = window.requestAnimationFrame(paint);
  }, [paint]);

  useEffect(() => {
    if (!sections.length) return;
    const state = live.current;
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.cancelAnimationFrame(state.frame);
      state.frame = 0;
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [sections, schedule]);

  const localY = (event: PointerEvent<HTMLElement>) => event.clientY - (railRef.current?.getBoundingClientRect().top ?? 0);

  function scrubTo(y: number, smooth: boolean) {
    const point = pointAt(y);
    if (!point) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: Math.max(0, scrollTarget(point.fraction)), behavior: smooth && !reduce ? 'smooth' : 'auto' });
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const state = live.current;
    const y = localY(event);
    state.pointerY = y;
    state.hovered = pointAt(y)?.index ?? -1;
    if (state.dragging) {
      if (!state.moved && Math.abs(event.clientY - state.downY) > 3) {
        state.moved = true;
        document.documentElement.classList.add('post-rail-scrubbing');
      }
      if (state.moved) scrubTo(y, false);
    }
    schedule();
  }

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0 || live.current.dragging) return;
    // Keep the drag even when the pointer leaves the rail. Some pointers can't be captured; the drag still works inside the rail.
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* no capture */ }
    Object.assign(live.current, { dragging: true, moved: false, downY: event.clientY, pointerY: localY(event) });
    schedule();
  }

  function endDrag(event: PointerEvent<HTMLElement>, cancelled = false) {
    const state = live.current;
    if (!state.dragging) return;
    if (!state.moved && !cancelled) scrubTo(localY(event), true);
    state.dragging = false;
    state.moved = false;
    document.documentElement.classList.remove('post-rail-scrubbing');
    const box = railRef.current?.getBoundingClientRect();
    const inside = box && event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (inside) {
      state.pointerY = localY(event);
      state.hovered = pointAt(state.pointerY)?.index ?? -1;
    } else {
      state.pointerY = null;
      state.hovered = -1;
    }
    schedule();
  }

  function onPointerLeave() {
    if (live.current.dragging) return;
    live.current.pointerY = null;
    live.current.hovered = -1;
    schedule();
  }

  // The pointer already moved the page; only keyboard activation follows the link.
  const onSegmentClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.detail !== 0) event.preventDefault();
  };
  const onSegmentFocus = (index: number) => () => {
    live.current.focused = index;
    schedule();
  };
  const onSegmentBlur = (event: FocusEvent<HTMLAnchorElement>) => {
    if (railRef.current?.contains(event.relatedTarget as Node)) return;
    live.current.focused = null;
    schedule();
  };

  if (!sections.length) return null;
  return (
    <nav
      ref={railRef}
      className="post-rail"
      aria-label="Sections"
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={(event) => endDrag(event)}
      onPointerCancel={(event) => endDrag(event, true)}
      onPointerLeave={onPointerLeave}
    >
      <div className="post-rail-lines">
        {sections.map((section, index) => (
          <a
            key={section.id}
            ref={(element) => { segmentRefs.current[index] = element; }}
            href={`#${section.id}`}
            className="post-rail-segment"
            style={{ '--weight': Math.max(1, section.words) } as CSSProperties}
            aria-label={`${section.label}, ${Math.max(1, Math.round(section.words / WORDS_PER_MINUTE))} min`}
            data-state="ahead"
            onClick={onSegmentClick}
            onFocus={onSegmentFocus(index)}
            onBlur={onSegmentBlur}
          >
            <span className="post-rail-line"><span ref={(element) => { fillRefs.current[index] = element; }} className="post-rail-fill" /></span>
          </a>
        ))}
      </div>
      <div ref={labelRef} className="post-rail-label" data-visible="false" aria-hidden="true">
        <div className="post-rail-label-card">
          <span ref={labelTitleRef} className="post-rail-label-title" />
          <span ref={labelTimeRef} className="post-rail-label-time" />
        </div>
      </div>
    </nav>
  );
}
