import { fileToDisplayUrl } from '../../shared/mediaUrl'
import type { RunSegment } from '../../shared/operatorRun'

export interface ImportedPresentation {
  id: string
  title: string
  slides: string[]
  thumbnailPaths?: string[]
  slideTexts?: string[]
  pptxPath?: string
  importedAt: number
}

type PresentationImportApi = Pick<NonNullable<Window['api']>, 'importPresentation' | 'loadPresentations' | 'savePresentations' | 'onPresentationProgress'>
  & Partial<Pick<NonNullable<Window['api']>, 'deletePresentation'>>

export async function preparePresentation(api: PresentationImportApi | undefined = window.api, progress?: (message: string) => void): Promise<ImportedPresentation | null> {
  if (!api?.importPresentation || !api.loadPresentations || !api.savePresentations) {
    throw new Error('Open the desktop app to import slides.')
  }
  const stop = progress && api.onPresentationProgress?.((page, total) => progress(`Preparing slide ${page} of ${total}…`))
  let result
  try {
    result = await api.importPresentation()
  } finally {
    stop?.()
  }
  if (!result?.success) {
    if (result?.error === 'Cancelled') return null
    throw new Error(result?.error || 'Slide import failed. Try choosing the file again.')
  }
  const data = result.data
  if (!Array.isArray(data?.slides) || data.slides.length === 0 || data.slides.some((slide: unknown) => typeof slide !== 'string' || !slide.trim())) {
    throw new Error('No usable slides were found. Try another presentation or PDF.')
  }
  if (typeof data.title !== 'string' || !data.title.trim() || (data.pptxPath !== undefined && typeof data.pptxPath !== 'string')) {
    throw new Error('The presentation could not be read. Try choosing the file again.')
  }
  const perPage = (list: unknown): list is string[] =>
    Array.isArray(list) && list.length === data.slides.length && list.every(value => typeof value === 'string')
  return {
    id: typeof data.id === 'string' && data.id ? data.id : `pres-${crypto.randomUUID()}`,
    title: data.title,
    slides: [...data.slides],
    ...(perPage(data.thumbnailPaths) ? { thumbnailPaths: data.thumbnailPaths } : {}),
    ...(perPage(data.slideTexts) ? { slideTexts: data.slideTexts } : {}),
    ...(data.pptxPath === undefined ? {} : { pptxPath: data.pptxPath }),
    importedAt: Date.now(),
  }
}

export async function importAndSavePresentation(api: PresentationImportApi | undefined = window.api, progress?: (message: string) => void): Promise<ImportedPresentation | null> {
  const presentation = await preparePresentation(api, progress)
  if (!presentation || !api) return null
  try {
    const existing = await api.loadPresentations()
    if (!Array.isArray(existing)) throw new Error('The presentation library could not be loaded. Restart the app and try again.')
    const saved = await api.savePresentations([...existing, presentation])
    if (!saved?.success) throw new Error(saved?.error || 'The presentation could not be saved. Try importing it again.')
  } catch (error) {
    await api.deletePresentation?.({ id: presentation.id, slides: presentation.slides }).catch(() => {})
    throw error
  }
  window.dispatchEvent(new Event('presentations-updated'))
  return presentation
}

/** A revised file replaces matching pages by position. Never move a queued cue to another page. */
export function relinkPresentation(segments: RunSegment[], oldPaths: string[], deck: ImportedPresentation): RunSegment[] {
  const index = new Map(oldPaths.map((path, i) => [path, i]))
  let changed = false
  const next = segments.map(segment => ({
    ...segment,
    items: segment.items.map(item => {
      if (item.source !== 'presentation' || !item.path) return item
      const at = index.get(item.path)
      if (at === undefined) return item
      const path = deck.slides[at]
      if (!path) throw new Error(`Slide ${at + 1} is queued in ${segment.label}. Remove that cue or choose a file that includes it.`)
      changed = true
      return { ...item, path, preview: presentationImageSrc(deck.thumbnailPaths?.[at] || path) }
    }),
  }))
  return changed ? next : segments
}

/** Imported slide paths may be bare filesystem paths or already-encoded file URLs. */
export function presentationImageSrc(path: string | null | undefined): string {
  if (!path || !/^file:\/\//i.test(path)) return fileToDisplayUrl(path)
  let localPath = path.replace(/^file:\/+/i, '/')
  // Decode once before the shared encoder so a URL's %20 does not become %2520.
  // Keep malformed literal percent signs intact; bare filesystem paths may contain them.
  localPath = localPath.split('/').map(part => {
    try { return decodeURIComponent(part) } catch { return part }
  }).join('/')
  return fileToDisplayUrl(localPath)
}
