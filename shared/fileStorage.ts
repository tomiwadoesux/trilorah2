import type { TriManifest } from './triPackage'

/** Decimal MB, as in the rest of the desktop storage UI. These are warnings, never archive limits. */
export const FILE_MB = [1, 5, 10, 25, 50, 100, 250, 500, 1000]
export const TOTAL_MB = [10, 25, 50, 100, 250, 500, 1000, 2000, 5000, 10000, 25000, 50000]
export const DEFAULT_FILE_WARNINGS = { fileMb: 10, totalMb: 1000 }
export type FileWarnings = typeof DEFAULT_FILE_WARNINGS

export function fileWarnings(value: unknown): FileWarnings {
  const saved = value as Partial<FileWarnings> | null
  return {
    fileMb: saved?.fileMb && FILE_MB.includes(saved.fileMb) ? saved.fileMb : DEFAULT_FILE_WARNINGS.fileMb,
    totalMb: saved?.totalMb && TOTAL_MB.includes(saved.totalMb) ? saved.totalMb : DEFAULT_FILE_WARNINGS.totalMb,
  }
}

export const storageGroups = {
  services: 'Services', media: 'Media', backgrounds: 'Backgrounds', presentations: 'Slides', packages: 'Imports',
} as const
export type StorageGroup = keyof typeof storageGroups
export interface StorageAsset { name: string; bytes: number }
export interface StorageFile extends StorageAsset {
  path: string
  group: StorageGroup
  assets?: StorageAsset[]
  problem?: 'unavailable' | 'contents'
}
export interface StorageFolder { group: StorageGroup; path: string; available: boolean }
export interface StorageReport {
  folders: StorageFolder[]
  files: StorageFile[]
  freeBytes: number | null
  incomplete: boolean
  warnings: FileWarnings
}

export function fileSize(bytes: number) {
  if (bytes < 1000) return bytes + ' B'
  const unit = bytes < 1e6 ? 1 : bytes < 1e9 ? 2 : bytes < 1e12 ? 3 : 4
  // Don't round a file just under a warning level up to that level.
  return Math.floor(bytes * 10 / 1000 ** unit) / 10 + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][unit]
}

export function largeFile(file: StorageFile, warnings: FileWarnings) {
  return file.bytes >= warnings.fileMb * 1e6 || !!file.assets?.some(asset => asset.bytes >= warnings.fileMb * 1e6)
}

export function storageTotals(files: StorageFile[], warnings: FileWarnings) {
  // The .tri on disk already includes its contents. An extracted copy is a separate file.
  const bytes = files.reduce((sum, file) => sum + file.bytes, 0)
  const flagged = files.filter(file => largeFile(file, warnings))
  return { bytes, flagged, overTotal: bytes >= warnings.totalMb * 1e6 }
}

/** Recover recognisable library labels instead of showing a content hash as a picture's name. */
export function packageContents(manifest: TriManifest): StorageAsset[] {
  const labels = new Map<string, string>()
  function label(token: unknown, name: string) {
    const id = typeof token === 'string' && /^tri-asset:([a-f0-9]{64}):/.exec(token)?.[1]
    if (id && name && !labels.has(id)) labels.set(id, name)
  }
  for (const item of manifest.categories.media ?? []) label(item.data?.url, item.label)
  // A run can still contain a picture after its card was removed.
  for (const item of manifest.categories.service ?? []) {
    if (!Array.isArray(item.data?.segments)) continue
    for (const segment of item.data.segments) {
      if (!Array.isArray(segment?.items)) continue
      for (const row of segment.items) {
        if (row?.source === 'media' && typeof row.label === 'string') label(row.path, row.label)
      }
    }
  }
  for (const item of manifest.categories.presentations ?? []) {
    const slides = item.data?.value?.slides
    if (Array.isArray(slides)) slides.forEach((token, index) => label(token, item.label + ' · Slide ' + (index + 1)))
  }
  return manifest.assets.map(asset => ({ name: labels.get(asset.id) || asset.name, bytes: asset.size }))
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))
}
