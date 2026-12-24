/** Renderer-owned commands. The desktop only displays labels and returns
 * the chosen id. Menu roles, accelerators and callbacks never cross IPC. */
export interface CollectionMenuEntry {
  id: string;
  label: string;
  separatorBefore?: boolean;
  checked?: boolean;
  items?: CollectionMenuEntry[];
}
export interface CollectionMenuRequest {
  x: number;
  y: number;
  entries: CollectionMenuEntry[];
}
