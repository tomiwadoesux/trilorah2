import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_FILE_WARNINGS, type StorageReport } from '../../shared/fileStorage'
import { publishStorage, storageKey, useFileStorage, watchFileStorage } from '../stores/fileStorage'
import { useNotificationStore } from '../stores/notificationStore'

function report(...sizes: number[]): StorageReport {
  return {
    files: sizes.map((bytes, i) => ({ path: '/media/Sunday ' + i + '.jpg', name: 'Sunday ' + i, bytes, group: 'media' })),
    folders: [], freeBytes: null, incomplete: false, warnings: { fileMb: 10, totalMb: 25 },
  }
}
const notices = () => useNotificationStore.getState().entries

describe('operator file warnings', () => {
  beforeEach(() => {
    useNotificationStore.setState({ entries: [] })
    useFileStorage.setState({ sizes: new Map(), warnings: DEFAULT_FILE_WARNINGS })
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('updates a single notice, escalates for a group of smaller files and clears after review', () => {
    publishStorage(report(10e6))
    expect(notices()).toMatchObject([{ target: 'files', severity: 'info', actions: [{ target: 'files' }] }])
    const index = useFileStorage.getState().sizes
    expect(index.get(storageKey('local-media://file/media/Sunday%200.jpg'))).toBe(10e6)
    expect(index.get(storageKey('file:///media/Sunday 0.jpg'))).toBe(10e6)
    useNotificationStore.getState().dismiss('file-storage')
    publishStorage(report(10e6))
    expect(notices()[0].dismissed).toBe(true)
    publishStorage(report(9e6, 8e6, 8e6))
    expect(notices()).toMatchObject([{ status: 'active', severity: 'warning', dismissed: false, detail: expect.stringContaining('25 MB combined') }])
    publishStorage({ ...report(), incomplete: true })
    expect(notices()[0].status).toBe('active')
    publishStorage({ ...report(9e6, 8e6, 8e6), warnings: DEFAULT_FILE_WARNINGS })
    expect(notices()).toMatchObject([{ status: 'resolved' }])
  })

  it('coalesces file changes and does not let a slow background read undo a newer review', async () => {
    vi.useFakeTimers()
    let complete!: (value: StorageReport) => void
    const scan = vi.fn(() => new Promise<StorageReport>(resolve => { complete = resolve }))
    const page = Object.assign(new EventTarget(), { api: { triStorage: scan }, setTimeout, clearTimeout })
    vi.stubGlobal('window', page)
    const stop = watchFileStorage()
    page.dispatchEvent(new Event('trilorah-files-changed'))
    page.dispatchEvent(new Event('presentations-updated'))
    await vi.advanceTimersByTimeAsync(1300)
    expect(scan).toHaveBeenCalledExactlyOnceWith(false)
    publishStorage({ ...report(), warnings: DEFAULT_FILE_WARNINGS })
    complete(report(30e6))
    await vi.advanceTimersByTimeAsync(0)
    expect(notices()).toEqual([])
    stop?.()
    page.dispatchEvent(new Event('trilorah-package-imported'))
    await vi.advanceTimersByTimeAsync(1300)
    expect(scan).toHaveBeenCalledTimes(1)
  })
})
