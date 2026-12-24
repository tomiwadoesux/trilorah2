import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { intersects, selectionRange, type SelectionBox } from '../../../shared/collectionSelection';

interface Marquee {
  node: HTMLElement;
  pointer: number;
  origin: { x: number; y: number };
  x: number;
  y: number;
  frame: number;
  moved: boolean;
  before: string[];
  previousAnchor: string | null;
  base: string[];
}

/** Cards keep ownership of plain activation and dragging. Only empty space
 * starts a marquee. Selection never activates a card or moves the preview. */
export function useCollectionSelection(keys: string[], attribute: `data-${string}`) {
  const [selection, setSelection] = useState<string[]>([]);
  const anchor = useRef<string | null>(null);
  const gesture = useRef<Marquee | null>(null);
  const [box, setBox] = useState<SelectionBox | null>(null);
  const selected = new Set(selection);
  const selectedKeys = keys.filter(key => selected.has(key));
  const selector = '[' + attribute + ']';

  const clear = () => { setSelection([]); };
  const selectOnly = (key: string) => { anchor.current = key; setSelection([key]); };
  const toggle = (key: string) => {
    anchor.current = key;
    setSelection(previous => previous.includes(key) ? previous.filter(k => k !== key) : [...previous, key]);
  };
  const extend = (key: string, additive: boolean, from = key) => {
    if (!anchor.current || !keys.includes(anchor.current)) anchor.current = from;
    const range = selectionRange(keys, anchor.current, key);
    setSelection(previous => additive ? [...new Set([...previous, ...range])] : range);
  };
  const modifiedClick = (key: string, event: MouseEvent) => {
    const additive = event.metaKey || event.ctrlKey;
    if (event.shiftKey) extend(key, additive);
    else if (additive) toggle(key);
    else { anchor.current = key; return false; }
    return true;
  };

  function finish(cancel: boolean) {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    cancelAnimationFrame(g.frame);
    if (g.node.hasPointerCapture(g.pointer)) g.node.releasePointerCapture(g.pointer);
    if (cancel) {
      anchor.current = g.previousAnchor;
      setSelection(g.before);
    }
    setBox(null);
  }

  useEffect(() => {
    const cancel = () => finish(true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      if (gesture.current) cancelAnimationFrame(gesture.current.frame);
    };
  }, []);

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || event.pointerType === 'touch' || gesture.current ||
      (event.target as Element).closest('button,input,textarea,select,a,[contenteditable],[role="menu"],[data-run-picker],' + selector)) return;
    const node = event.currentTarget;
    const rect = node.getBoundingClientRect();
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    gesture.current = {
      node, pointer: event.pointerId, frame: 0, moved: false, x: event.clientX, y: event.clientY,
      origin: { x: event.clientX - rect.left + node.scrollLeft, y: event.clientY - rect.top + node.scrollTop },
      base: additive ? selectedKeys : [], before: selectedKeys, previousAnchor: anchor.current,
    };
    node.setPointerCapture(event.pointerId);
    node.focus({ preventScroll: true });
    if (!additive) clear();
    event.preventDefault();
  }

  function update(g: Marquee) {
    const { node, origin } = g;
    const rect = node.getBoundingClientRect();
    const x = Math.max(0, Math.min(node.scrollWidth, g.x - rect.left + node.scrollLeft));
    const y = Math.max(0, Math.min(node.scrollHeight, g.y - rect.top + node.scrollTop));
    if (!g.moved && Math.hypot(x - origin.x, y - origin.y) < 4) return;
    g.moved = true;
    const area = { left: Math.min(origin.x, x), top: Math.min(origin.y, y), width: Math.abs(x - origin.x), height: Math.abs(y - origin.y) };
    const viewport = { ...area, left: area.left + rect.left - node.scrollLeft, top: area.top + rect.top - node.scrollTop };
    const hits = [...node.querySelectorAll<HTMLElement>(selector)]
      .filter(card => intersects(viewport, card.getBoundingClientRect()))
      .map(card => card.getAttribute(attribute)!);
    setBox(area);
    if (hits.length) anchor.current = hits[0];
    const next = [...new Set([...g.base, ...hits])];
    setSelection(prev => prev.length === next.length && prev.every((k, i) => k === next[i]) ? prev : next);
    // Keep scrolling even when the mouse stops moving at an edge.
    const dy = g.y > rect.bottom - 24 ? 8 : g.y < rect.top + 24 ? -8 : 0;
    if (dy && (dy < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight - 1)) {
      g.frame = requestAnimationFrame(() => { node.scrollTop += dy; update(g); });
    }
  }
  const marqueeProps = {
    onPointerDown: start,
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const g = gesture.current;
      if (!g || g.pointer !== event.pointerId) return;
      cancelAnimationFrame(g.frame);
      g.x = event.clientX;
      g.y = event.clientY;
      update(g);
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) { if (gesture.current?.pointer === event.pointerId) finish(false); },
    onPointerCancel(event: PointerEvent<HTMLDivElement>) { if (gesture.current?.pointer === event.pointerId) finish(true); },
    onLostPointerCapture(event: PointerEvent<HTMLDivElement>) { if (gesture.current?.pointer === event.pointerId) finish(true); },
  };

  function handleKey(event: KeyboardEvent<HTMLElement>, focusSelector: string, columns: number) {
    const additive = event.metaKey || event.ctrlKey;
    if (event.key === 'Escape' && (gesture.current || selectedKeys.length)) {
      if (gesture.current) finish(true);
      else clear();
    } else if (additive && !event.altKey && event.key.toLowerCase() === 'a') {
      setSelection(keys);
      anchor.current ??= keys[0] ?? null;
    } else if (!event.altKey && !additive && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      const current = (event.target as HTMLElement).closest(selector)?.getAttribute(attribute);
      if (!current && event.target !== event.currentTarget && !(event.target as HTMLElement).hasAttribute('data-selection-grid')) return false;
      const index = current ? keys.indexOf(current) : -1;
      const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' ? -columns : columns;
      const next = event.key === 'End' ? keys.at(-1) : index < 0 || event.key === 'Home' ? keys[0] : keys[index + delta];
      if (next) {
        if (event.shiftKey) extend(next, false, current ?? next);
        else anchor.current = next;
        const card = [...event.currentTarget.querySelectorAll<HTMLElement>(selector)].find(node => node.getAttribute(attribute) === next);
        card?.querySelector<HTMLElement>(focusSelector)?.focus();
      }
    } else return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  return { selectedKeys, box, marqueeProps, handleKey, modifiedClick, toggle, selectOnly, clear };
}
