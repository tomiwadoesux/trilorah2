import { useEffect, useRef, useState } from 'react';
import { PencilIcon } from '../../ui/icons';
import { Key } from './Key';

const IDLE_MS = 45_000;
const WARNING_MS = 10_000;

/** The full-page rehearsal owns the input surface. Only mount this while in Maker.
 * An absolute deadline survives a throttled background window. Hover, incoming
 * text and level meters never keep an unattended monitor in the editor. */
export function MakerReturn({ onReturn }: { onReturn: () => void }) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const stay = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let deadline = Date.now() + IDLE_MS;
    let timer: number;
    let dragging = false;

    function check() {
      window.clearTimeout(timer);
      const ms = deadline - Date.now();
      if (ms <= 0) {
        onReturn();
        return;
      }
      const seconds = Math.ceil(ms / 1000);
      setRemaining(ms <= WARNING_MS ? seconds : null);
      const delay = ms > WARNING_MS ? ms - WARNING_MS : ms - (seconds - 1) * 1000;
      timer = window.setTimeout(check, delay);
    }

    function reset(event: Event) {
      // Let the Stay button receive its click before hiding the countdown.
      if (event.target instanceof Node && stay.current?.contains(event.target) && event.type !== 'click') return;
      if (event.type === 'keydown' && (event as KeyboardEvent).key === 'Escape') {
        onReturn();
        return;
      }
      deadline = Date.now() + IDLE_MS;
      check();
    }

    function press(event: PointerEvent) {
      if (event.target instanceof HTMLInputElement && event.target.type === 'range') {
        dragging = true;
        window.clearTimeout(timer);
        setRemaining(null);
      } else reset(event);
    }

    function release(event: Event) {
      if (!dragging) return;
      dragging = false;
      reset(event);
    }

    function input(event: Event) {
      if (!dragging) reset(event);
    }
    function resume() {
      if (!dragging) check();
    }

    const abort = new AbortController();
    const options = { capture: true, signal: abort.signal };
    window.addEventListener('pointerdown', press, options);
    for (const name of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(name, release, options);
    for (const name of ['keydown', 'input', 'click', 'change', 'wheel']) window.addEventListener(name, input, options);
    document.addEventListener('visibilitychange', resume, options);
    check();
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [onReturn]);

  return <div className="op-return">
    <span className="op-sr" role="status">{remaining === null
      ? 'Maker. Draft only. View returns to Live after 45 seconds of inactivity.'
      : 'Returning to Live view in ten seconds. Choose Stay to keep editing.'}</span>
    {remaining === null
      ? <span className="op-draft-label"><PencilIcon size={14} /> Draft only</span>
      : <>
        <span role="timer">Back to Live<span className="op-view-word"> view</span> in {remaining}s</span>
        <Key ref={stay} className="op-stay">Stay</Key>
        <i className="op-remaining" aria-hidden style={{ transform: 'scaleX(' + remaining / 10 + ')' }} />
      </>}
  </div>;
}
