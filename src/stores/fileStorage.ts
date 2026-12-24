import { create } from 'zustand'
import { DEFAULT_FILE_WARNINGS, fileSize, storageTotals, type StorageReport } from '../../shared/fileStorage'
import { fileToDisplayUrl } from '../../shared/mediaUrl'
import { useNotificationStore } from './notificationStore'

export const useFileStorage = create(() => ({
  sizes: new Map<string, number>(),
  warnings: DEFAULT_FILE_WARNINGS,
}))

/** The stock picker wrote unescaped URLs, the laptop importer writes encoded ones. */
export function storageKey(value: string | undefined) {
  const url = fileToDisplayUrl(value)
  try { return decodeURIComponent(url) } catch { return url }
}

/** The operator gets one updatable notice even after a batch import or multiple autosaves. */
export function publishStorage(report: StorageReport) {
  const { files, warnings } = report
  const sizes = new Map<string, number>()
  for (const file of files) {
    if (file.problem !== 'unavailable') sizes.set(storageKey(file.path), file.bytes)
  }
  useFileStorage.setState({ sizes, warnings })
  const { flagged, overTotal, bytes } = storageTotals(files, warnings)
  const notices = useNotificationStore.getState()
  const id = 'file-storage'
  if (!flagged.length && !overTotal) {
    if (!report.incomplete) notices.resolve(id, 'The files checked are below your storage warnings.')
    return
  }
  const lines: string[] = []
  if (flagged.length) lines.push(flagged.length === 1 ? '1 large file' : flagged.length + ' large files')
  if (overTotal) lines.push(fileSize(bytes) + ' combined')
  notices.receive({
    id, title: 'Review file sizes', severity: overTotal ? 'warning' : 'info', target: 'files',
    detail: lines.join(' · ') + '. Check where your services and media are saved.',
    actions: [{ kind: 'navigate', label: 'Review storage', target: 'files' }],
  })
}

export function watchFileStorage() {
  const scan = window.api?.triStorage
  if (!scan) return
  let disposed = false
  let timer: number
  let busy = false
  let pending = false
  const check = async () => {
    if (busy) { pending = true; return }
    busy = true
    try {
      const previous = useFileStorage.getState()
      const report = await scan(false)
      // A newer interactive review or warning change takes precedence.
      if (!disposed && !pending && previous === useFileStorage.getState()) publishStorage(report)
    } catch { /* Keep the last known result. The Storage page offers a retry. */ }
    finally {
      busy = false
      if (!disposed && pending) { pending = false; schedule() }
    }
  }
  const schedule = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(check, 1200)
  }
  const events = ['trilorah-files-changed', 'trilorah-package-imported', 'presentations-updated']
  events.forEach(name => window.addEventListener(name, schedule))
  schedule()
  return () => {
    disposed = true
    window.clearTimeout(timer)
    events.forEach(name => window.removeEventListener(name, schedule))
  }
}
