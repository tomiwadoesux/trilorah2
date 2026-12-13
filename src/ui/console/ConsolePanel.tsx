import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { CloseIcon } from '../icons';

/** A modal interlock keeps the transport and double-space shortcut behind
 * the open panel. Retaining the panel's children keeps catches subscribed. */
export function ConsolePanel({ title, open, close, children, wide = false }: {
  title: string;
  open: boolean;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    if (!open) return;
    node.showModal();
    const selected = node.querySelector<HTMLElement>('[data-current=true], input[data-focus]');
    selected?.focus();
    return () => node.close();
  }, [open]);
  return <dialog className="tc-panel" data-wide={wide} ref={ref} aria-labelledby={id}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="tc-panel-rim">
      <header className="tc-panel-header">
        <strong id={id}>{title}</strong>
        <button type="button" className="tc-key" aria-label={'Close ' + title} onClick={close}><CloseIcon size={17} /></button>
      </header>
      <div className="tc-panel-bed">{children}</div>
    </div>
  </dialog>;
}
