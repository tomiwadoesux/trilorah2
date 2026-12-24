import { Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import type { CollectionMenuEntry, CollectionMenuRequest } from '../shared/collectionMenu'

function menuRows(entries: CollectionMenuEntry[], choose: (id: string) => void, depth = 0): MenuItemConstructorOptions[] {
  if (depth > 1 || !Array.isArray(entries) || entries.length > 200) throw new Error('Unsupported menu')
  const rows: MenuItemConstructorOptions[] = []
  for (const entry of entries) {
    if (typeof entry.id !== 'string' || typeof entry.label !== 'string') throw new Error('Invalid menu entry')
    if (entry.separatorBefore && rows.length) rows.push({ type: 'separator' })
    const label = entry.label.slice(0, 140).replace(/[\r\n\t]/g, ' ')
    if (entry.items) {
      rows.push({ label, submenu: menuRows(entry.items, choose, depth + 1) })
    } else {
      rows.push({
        label, click: () => choose(entry.id),
        ...(typeof entry.checked === 'boolean' ? { type: 'radio', checked: entry.checked } : {}),
      })
    }
  }
  return rows
}

/** Register only on the operator window. Output and auxiliary windows have
 * their own WebContents and cannot request a menu over the operator. */
export function installCollectionMenus(window: BrowserWindow) {
  const contents = window.webContents
  contents.ipc.handle('collection-menu', (event, request: CollectionMenuRequest) => {
    if (event.senderFrame !== contents.mainFrame || !Number.isFinite(request.x) || !Number.isFinite(request.y)) {
      throw new Error('Invalid menu request')
    }
    return new Promise<string | null>(resolve => {
      const menu = Menu.buildFromTemplate(menuRows(request.entries, resolve))
      const zoom = contents.getZoomFactor()
      menu.popup({
        window,
        x: Math.round(request.x * zoom), y: Math.round(request.y * zoom),
        callback: () => setImmediate(() => resolve(null)),
      })
    })
  })

  // A note, search query or rename field owns its text-editing commands.
  contents.on('context-menu', (_event, params) => {
    if (!params.isEditable) return
    const f = params.editFlags
    Menu.buildFromTemplate([
      { role: 'undo', enabled: f.canUndo }, { role: 'redo', enabled: f.canRedo },
      { type: 'separator' },
      { role: 'cut', enabled: f.canCut }, { role: 'copy', enabled: f.canCopy },
      { role: 'paste', enabled: f.canPaste },
      { type: 'separator' }, { role: 'selectAll', enabled: f.canSelectAll },
    ]).popup({ window, frame: params.frame ?? undefined })
  })
}
