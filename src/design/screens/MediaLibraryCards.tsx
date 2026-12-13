import { useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { CheckIcon, CloseIcon, MediaIcon, PaletteIcon, PlayIcon, PlusIcon, TrashIcon, cx } from '../../ui';
import { useCollectionSelection } from '../../ui/primitives/useCollectionSelection';
import { useDrag, type DragItem, type SourceBinding } from './drag';
import { useRun } from './run';
import { ContextMenu, useContextMenu, type ContextMenuItem } from './run/ContextMenu';
import { mediaSrc, type ThemeMedia } from './mediaLibrary';
import { canBeBackground } from '../../lib/backgroundDrop';
import './mediaLibraryCards.css';

function queueItem(media: ThemeMedia): DragItem {
  return { source: 'media', label: media.label, preview: mediaSrc(media), path: media.url, mediaKind: media.kind ?? 'photo', ...(media.playback ? { playback: media.playback } : {}) };
}

export function MediaLibraryGrid({ items, previewId, liveId, backgroundId, filters, notice, dragHint, folderControl,
  onPreview, onBackground, onRemove, onDismissNotice }: {
  items: ThemeMedia[];
  previewId?: string;
  liveId?: string;
  backgroundId: string;
  filters: ReactNode;
  folderControl?: (media: ThemeMedia) => ReactNode;
  notice: string;
  dragHint: string;
  onPreview: (media: ThemeMedia) => void;
  onBackground: (media: ThemeMedia) => void;
  onRemove: (media: ThemeMedia) => void;
  onDismissNotice: () => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const run = useRun();
  const drag = useDrag();
  const menu = useContextMenu();
  const selection = useCollectionSelection(items.map(item => item.id), 'data-media-id');
  const selected = new Set(selection.selectedKeys);
  const batch = items.filter(item => selected.has(item.id));
  const count = batch.length;
  const available = count > 0 && batch.every(item => item.url);
  const subject = items.find(item => item.id === menu.at?.from?.closest<HTMLElement>('[data-media-id]')?.dataset.mediaId);
  const noun = items[0]?.kind === 'video' ? 'video' : 'picture';
  const addLabel = `Add ${count} ${noun}${count === 1 ? '' : 's'} to run`;
  const focusGrid = () => grid.current?.focus({ preventScroll: true });
  const clear = () => { selection.clear(); focusGrid(); };
  const afterDrop = () => { selection.clear(); onDismissNotice(); };
  const add = () => {
    if (!available) return;
    run.dropInto(null, batch.map(queueItem));
    afterDrop();
    focusGrid();
  };
  const undo = () => { run.undoMediaAddition(); focusGrid(); };
  const actions: ContextMenuItem[] = [];
  if (subject) {
    if (available) actions.push({ id: 'add', label: addLabel, icon: <PlusIcon size={14} /> });
    actions.push({ id: 'preview', label: 'Preview ' + subject.label, icon: <PlayIcon size={13} /> });
    if (count === 1 && canBeBackground(subject)) actions.push({ id: 'theme', label: 'Use as a background', icon: <PaletteIcon size={14} /> });
    actions.push({ id: 'clear-selection', label: 'Clear selection', icon: <CloseIcon size={14} /> });
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (drag.active || menu.at || (event.target as HTMLElement).closest('[role="menu"], select')) return;
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'z' && run.lastMediaCount) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) undo();
      return;
    }
    const columns = grid.current && ['ArrowUp', 'ArrowDown'].includes(event.key)
      ? getComputedStyle(grid.current).gridTemplateColumns.split(' ').length : 1;
    if (selection.handleKey(event, '.media-library-card__select', columns)) {
      if (event.key === 'Escape' && !(event.target as Element).closest('[data-media-id]')) focusGrid();
      onDismissNotice();
    }
  }

  return <div className="media-collection" onKeyDown={onKey}>
    <div className="media-collection__bar">
      <div className="media-collection__actions">
        <span role="status" className="media-collection__status">
          {dragHint || (count ? `${count} selected` : notice || (run.lastMediaCount
            ? `Added ${run.lastMediaCount} to Run of Show` : 'Click to preview · Drag from a gap to select'))}
        </span>
        {!dragHint && (count ? <>
          <button type="button" data-guide="media-add-run" className="media-collection__add" disabled={!available}
            aria-label={addLabel} onClick={add}><PlusIcon size={14} />Add to run</button>
          <button type="button" data-guide="media-clear-selection" aria-label="Clear selection" title="Clear selection · Esc" onClick={clear}><CloseIcon size={14} /></button>
        </> : run.lastMediaCount && !notice ? <button type="button" data-guide="media-undo" onClick={undo}>Undo</button> : null)}
      </div>
      {filters}
    </div>
    <div ref={grid} data-selection-grid className="media-library-grid" role="region" aria-label="Pictures and videos" tabIndex={0}
      data-selecting={selection.box ? true : undefined} {...selection.marqueeProps}>
      {items.map(media => {
        const marked = selected.has(media.id);
        const grouped = marked && count > 1;
        const target = () => { if (!marked) selection.selectOnly(media.id); onDismissNotice(); };
        return <MediaLibraryCard key={media.id} media={media} marked={marked} preview={media.id === previewId}
          folderControl={folderControl?.(media)}
          live={media.id === backgroundId || media.id === liveId}
          dragProps={media.url && (!grouped || available) ? drag.bind(() => grouped
            ? { source: 'media', label: `${count} ${noun}s`, preview: mediaSrc(media), batch: batch.map(queueItem) }
            : { ...queueItem(media), mediaId: media.id }, afterDrop) : undefined}
          onContextMenu={event => { if ((event.target as HTMLElement).closest('select')) return; target(); menu.pointer.onContextMenu(event); }}
          onKeyDown={event => {
            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
              target();
              menu.keys.onKeyDown(event);
            } else if (event.key === ' ') {
              event.preventDefault();
              if (!event.repeat) { selection.toggle(media.id); onDismissNotice(); }
            }
          }}
          onSelect={event => {
            onDismissNotice();
            if (selection.modifiedClick(media.id, event)) return;
            selection.clear();
            onPreview(media);
          }}
          onToggle={event => {
            onDismissNotice();
            if (!selection.modifiedClick(media.id, event)) selection.toggle(media.id);
          }}
          onBackground={canBeBackground(media) ? () => onBackground(media) : undefined}
          onRemove={media.url ? () => onRemove(media) : undefined} />;
      })}
      {selection.box && <div className="run-selection-box" aria-hidden style={selection.box} />}
    </div>
    <ContextMenu at={menu.at} items={actions} label="Media actions" onClose={menu.close} onSelect={action => {
      if (!subject) return;
      if (action.id === 'add') add();
      else if (action.id === 'clear-selection') clear();
      else if (action.id === 'preview') onPreview(subject);
      else if (action.id === 'theme') onBackground(subject);
      if (action.id === 'preview' || action.id === 'theme') menu.at?.from?.focus({ preventScroll: true });
    }} />
  </div>;
}

function MediaLibraryCard({ media, marked, preview, live, dragProps, onContextMenu, onKeyDown, onSelect, onToggle, onBackground, onRemove, folderControl }: {
  media: ThemeMedia;
  marked: boolean;
  preview: boolean;
  live: boolean;
  dragProps?: SourceBinding;
  onContextMenu: (event: MouseEvent<HTMLElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
  onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
  onBackground?: () => void;
  onRemove?: () => void;
  /** The card's folder, as a control the shelf supplies (a select of its folders). */
  folderControl?: ReactNode;
}) {
  const { label, detail } = media;
  const src = mediaSrc(media);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const video = media.kind === 'video';
  const available = failedSrc !== src && (!video || media.poster);
  return <article data-media-id={media.id} onContextMenu={onContextMenu}
    className={cx('media-library-card tri-rounded-control', preview && 'is-preview', live && 'is-live', marked && 'is-marked')}>
    <button type="button" data-guide="media-card" className="media-library-card__select"
      aria-label={`Preview ${label}${detail ? ' — ' + detail : ''}${marked ? ', selected' : ''}${live ? ', live' : ''}`} aria-pressed={preview}
      {...dragProps} onKeyDown={onKeyDown} onClick={onSelect}>
      <span className="media-library-card__image">
        {available ? <img src={src} alt="" draggable={false} loading="lazy" onError={() => setFailedSrc(src)} />
          : <span className="media-library-card__fallback"><MediaIcon size={24} /><span>{video && !media.poster ? 'No video thumbnail' : 'Preview unavailable'}</span></span>}
        {video && <span className="media-library-card__video" aria-hidden><PlayIcon size={18} /></span>}
        {(live || preview) && <span className="media-library-card__state">
          {live ? <span aria-hidden className="media-library-card__live-dot" /> : <PlayIcon size={11} />}
          {live && preview ? 'live · preview' : live ? 'live' : 'preview'}
        </span>}
      </span>
      <span className="media-library-card__caption">
        <span className="media-library-card__name" title={label}>{label}</span>
        <span className="media-library-card__detail" title={detail}>{detail || (video ? 'Video file' : 'Picture file')}</span>
      </span>
    </button>
    <div className="media-library-card__footer">
      <button type="button" data-guide="media-select" role="checkbox" aria-checked={marked}
        aria-label={`Select ${label}`} className="media-library-card__kind" onClick={onToggle}>
        <span aria-hidden>{marked && <CheckIcon size={12} />}</span>{video ? 'video' : 'picture'}
      </button>
      {folderControl && <span className="media-library-card__folder">{folderControl}</span>}
      <div className="media-library-card__actions">
        {onBackground && <button type="button" data-guide="media-to-themes" title="Use as a background" aria-label={`use ${label} as a background`} onClick={onBackground}><PaletteIcon size={14} /></button>}
        {onRemove && <button type="button" data-guide="media-delete" title="Remove from library" aria-label={`delete ${label}`} onClick={onRemove}><TrashIcon size={14} /></button>}
      </div>
    </div>
  </article>;
}
