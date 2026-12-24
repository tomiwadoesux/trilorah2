import { lstat, opendir, statfs } from 'node:fs/promises'
import path from 'node:path'
import { fileWarnings, storageGroups, type StorageFile, type StorageGroup, type StorageReport } from '../../shared/fileStorage'
import { listTriContents } from './triArchive'

export function servicesFolder(documents: string) {
  return path.join(documents, 'Trilorah', 'Services')
}

interface StorageSources {
  userData: string
  documents: string
  services: (string | undefined)[]
  warnings: unknown
}

/** Never search the rest of Documents, an external drive or Electron's profile.
 * Only the interactive review reads package metadata. Background checks use sizes. */
export async function scanFileStorage(sources: StorageSources, contents: boolean): Promise<StorageReport> {
  const { userData, documents } = sources
  const report: StorageReport = {
    files: [], folders: [], incomplete: false, warnings: fileWarnings(sources.warnings),
    freeBytes: await statfs(userData).then(s => s.bavail * s.bsize).catch(() => null),
  }
  const seen = new Set<string>()
  const addFile = async (file: string, group: StorageGroup) => {
    const key = process.platform === 'win32' ? file.toLowerCase() : file
    if (seen.has(key)) return
    seen.add(key)
    const item: StorageFile = { group, path: file, name: path.basename(file), bytes: 0 }
    const info = await lstat(file).catch(() => null)
    if (!info?.isFile()) {
      item.problem = 'unavailable'
    } else {
      item.bytes = info.size
      if (contents && group === 'services') {
        try { item.assets = await listTriContents(file) }
        catch { item.problem = 'contents' }
      }
    }
    report.files.push(item)
  }
  // Iterate one directory at a time. No synchronous reads, following links or
  // unbounded Promise.all over every slide in a church's library.
  const walk = async (dir: string, group: StorageGroup, depth = 0): Promise<boolean> => {
    try {
      if (!(await lstat(dir)).isDirectory()) { report.incomplete = true; return false }
      for await (const entry of await opendir(dir)) {
        if (entry.name.startsWith('.') || entry.name.endsWith('.tmp') || (group === 'media' && entry.name.includes('.part.'))) continue
        const file = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          if (depth < 16) await walk(file, group, depth + 1)
          else report.incomplete = true
        } else if (entry.isFile() && (group !== 'services' || /\.tri$/i.test(file))) {
          await addFile(file, group)
        }
      }
      return true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') report.incomplete = true
      return false
    }
  }
  for (const group of Object.keys(storageGroups) as StorageGroup[]) {
    const dir = group === 'services' ? servicesFolder(documents) : path.join(userData, group)
    report.folders.push({ group, path: dir, available: await walk(dir, group) })
  }
  for (const file of sources.services) {
    if (typeof file === 'string' && path.isAbsolute(file) && /\.tri$/i.test(file)) await addFile(path.resolve(file), 'services')
  }
  report.files.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))
  return report
}

/** Opening a folder must never turn into launching an arbitrary file supplied by the renderer. */
export async function storageTarget(report: StorageReport | undefined, target: unknown) {
  if (!report || typeof target !== 'string') return null
  const folder = report.folders.find(row => row.available && row.path === target)
  const file = report.files.find(row => row.path === target && row.problem !== 'unavailable')
  if (!folder && !file) return null
  const info = await lstat(target).catch(() => null)
  if (folder && info?.isDirectory()) return 'folder'
  if (file && info?.isFile()) return 'file'
  return null
}
