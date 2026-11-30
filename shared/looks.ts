/**
 * Named looks: a saved set of display settings a song can call its own.
 *
 * Trilorah had one look for everything — the global display settings. The
 * other presentation apps let each song remember a theme (EasyWorship's
 * layouts, OpenLP's theme_name, MediaShout's applied template), and the
 * import work of November 2026 brought that in. A look is a PARTIAL set of
 * the same keys the settings already use for the wall, so applying one is
 * spreading it over the settings; nothing on the output learns a new field.
 *
 * Looks live in the settings store under `looks`; a song points at one with
 * `lookId` (shared/types SongDetails). A run-of-service row can also carry a
 * background of its own, which main folds into the same override shape
 * (electron/output/songLook.ts), so the wall only ever sees one thing: the
 * settings, with some keys overridden while this content is up.
 */

/** The display keys a look may override — the wall's appearance, never a device, a Bible version or a credential. */
export const LOOK_KEYS = [
  'scriptureFontPreset', 'defaultFontFamily', 'defaultFontSize', 'defaultFontWeight',
  'textShadow', 'textOutline', 'defaultTextColor', 'overlayOpacity',
  'defaultBackgroundUrl', 'backgroundBlur', 'backgroundFit', 'backgroundPosition',
  'backgroundVideoSpeed', 'backgroundVideoBass', 'backgroundVideoSound',
  'verseLayout', 'textAlign', 'safeMargin', 'textWidth', 'textCase', 'textSpacing',
] as const

export type LookKey = (typeof LOOK_KEYS)[number]
export type LookSettings = Partial<Record<LookKey, string | number | boolean>>

export interface Look {
  id: string
  name: string
  settings: LookSettings
}

const isLookKey = (key: string): key is LookKey => (LOOK_KEYS as readonly string[]).includes(key)
const plain = (value: unknown): value is string | number | boolean => ['string', 'number', 'boolean'].includes(typeof value) && (typeof value !== 'number' || Number.isFinite(value))

/** The look-able keys of a settings object, as they are now. */
export function pickLook(settings: Record<string, unknown> | null | undefined): LookSettings {
  const picked: LookSettings = {}
  if (!settings) return picked
  for (const [key, value] of Object.entries(settings)) if (isLookKey(key) && plain(value)) picked[key] = value
  return picked
}

/** Whatever is stored under `looks`, reduced to well-formed looks; junk is dropped, never thrown. */
export function sanitizeLooks(value: unknown): Look[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const looks: Look[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const { id, name, settings } = item as Record<string, unknown>
    if (typeof id !== 'string' || !id || seen.has(id) || typeof name !== 'string' || !name.trim()) continue
    seen.add(id)
    looks.push({ id, name: name.trim().slice(0, 80), settings: pickLook(settings && typeof settings === 'object' ? settings as Record<string, unknown> : {}) })
    if (looks.length >= 200) break
  }
  return looks
}

/**
 * What a piece of content overrides while it is up: its song's look, with a
 * background of the row's own on top. Undefined when there is nothing to say.
 */
export function lookOverrides(look: Look | undefined, background?: string): LookSettings | undefined {
  const overrides: LookSettings = { ...(look?.settings ?? {}) }
  if (typeof background === 'string' && background) overrides.defaultBackgroundUrl = background
  return Object.keys(overrides).length ? overrides : undefined
}
