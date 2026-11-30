import { useSyncExternalStore } from 'react';

/*
 * Folders for the media shelf.
 *
 * The folder index lives in main (electron/library/folders.ts): a thin
 * overlay of folder records and a one-folder-per-item map, saved under
 * userData/library-folders/media.json and carried in a .tri package. This is
 * the renderer's copy of it, read through window.api.folders and refreshed
 * after every change, so the shelf can draw its folder strip and each card's
 * folder without a round trip per card. Without an engine (the design
 * sandbox) the same shape lives in localStorage, so the shelf behaves the
 * same either way. Items are never owned here: removing a folder leaves its
 * pictures on the shelf, unfoldered.
 */

export interface MediaFolder {
  id: string;
  name: string;
  color?: string;
  order: number;
  createdAt: number;
}

export interface MediaFolderState {
  folders: MediaFolder[];
  /** media id → folder id */
  items: Record<string, string>;
  loaded: boolean;
}

const LIBRARY = 'media' as const;
const LOCAL_KEY = 'trilorah_media_folders';
const EMPTY: MediaFolderState = { folders: [], items: {}, loaded: false };

let state: MediaFolderState = EMPTY;
const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };
const set = (next: Omit<MediaFolderState, 'loaded'>) => {
  state = { folders: [...next.folders].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt), items: { ...next.items }, loaded: true };
  emit();
};

const api = () => (typeof window === 'undefined' ? undefined : window.api?.folders);

function readLocal(): Omit<MediaFolderState, 'loaded'> {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null') as Partial<MediaFolderState> | null;
    const folders = Array.isArray(raw?.folders) ? raw.folders.filter((f): f is MediaFolder => !!f && typeof f.id === 'string' && typeof f.name === 'string') : [];
    const known = new Set(folders.map((f) => f.id));
    const items = raw?.items && typeof raw.items === 'object' ? Object.fromEntries(Object.entries(raw.items).filter(([, folder]) => typeof folder === 'string' && known.has(folder))) : {};
    return { folders, items };
  } catch { return { folders: [], items: {} }; }
}
function writeLocal(next: Omit<MediaFolderState, 'loaded'>) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(next)); } catch { /* A full or blocked store: the shelf still shows the change this session. */ }
  set(next);
}

/** Re-read from main (pruning mappings for media no longer on the shelf) or from localStorage. */
export async function refreshMediaFolders(itemIds?: string[]): Promise<void> {
  const folders = api();
  if (!folders) { set(readLocal()); return; }
  try {
    const result = await folders.list(LIBRARY, itemIds);
    set({ folders: result.folders, items: result.items ?? {} });
  } catch { if (!state.loaded) set({ folders: [], items: {} }); }
}

export async function createMediaFolder(name: string): Promise<MediaFolder | null> {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const folders = api();
  if (folders) {
    const created = await folders.create(LIBRARY, trimmed);
    await refreshMediaFolders();
    return created;
  }
  const local = readLocal();
  const created: MediaFolder = { id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`, name: trimmed, order: local.folders.length, createdAt: Date.now() };
  writeLocal({ folders: [...local.folders, created], items: local.items });
  return created;
}

export async function renameMediaFolder(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const folders = api();
  if (folders) { await folders.rename(LIBRARY, id, trimmed); await refreshMediaFolders(); return; }
  const local = readLocal();
  writeLocal({ folders: local.folders.map((f) => (f.id === id ? { ...f, name: trimmed } : f)), items: local.items });
}

/** The folder goes; its pictures stay on the shelf, unfoldered. */
export async function removeMediaFolder(id: string): Promise<void> {
  const folders = api();
  if (folders) { await folders.remove(LIBRARY, id); await refreshMediaFolders(); return; }
  const local = readLocal();
  writeLocal({ folders: local.folders.filter((f) => f.id !== id), items: Object.fromEntries(Object.entries(local.items).filter(([, folder]) => folder !== id)) });
}

export async function moveMediaToFolder(itemId: string, folderId: string | null): Promise<void> {
  const folders = api();
  if (folders) { await folders.moveItem(LIBRARY, itemId, folderId); await refreshMediaFolders(); return; }
  const local = readLocal();
  const items = { ...local.items };
  if (folderId) items[itemId] = folderId; else delete items[itemId];
  writeLocal({ folders: local.folders, items });
}

export function getMediaFolders(): MediaFolderState { return state; }

export function useMediaFolders(): MediaFolderState {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
    () => state,
  );
}
