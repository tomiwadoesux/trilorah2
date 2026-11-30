/**
 * The look a piece of live content carries onto the wall.
 *
 * A song remembers a named look (shared/types SongDetails.lookId), and a row
 * in the run of service can carry a background of its own. Neither reaches
 * the output as an id: main resolves both here into the override shape the
 * output spreads over its settings (shared/looks lookOverrides), so a
 * projector window never needs the song library or the looks list.
 */
import type { LiveContent } from '../../shared/liveContent'
import { lookOverrides, sanitizeLooks, type Look } from '../../shared/looks'

export interface LookSources {
  /** The song's remembered look id, by library song id; null when unknown. */
  lookIdFor: (songId: string) => string | null | undefined
  /** Whatever the settings hold under `looks`. */
  looks: unknown
}

/** The library song a song card or run row came from: its own field, else the card id's prefix. */
export function songIdOf(content: LiveContent): string | undefined {
  if (content.kind !== 'song') return undefined
  if (content.songId) return content.songId
  const prefix = content.id?.split('/')[0]
  return prefix || undefined
}

/** The content with its `look` filled in (or removed): what the output should draw it with. */
export function resolveLook(content: LiveContent, sources: LookSources): LiveContent {
  let look: Look | undefined
  const songId = songIdOf(content)
  if (songId) {
    const lookId = sources.lookIdFor(songId)
    if (lookId) look = sanitizeLooks(sources.looks).find(candidate => candidate.id === lookId)
  }
  const overrides = lookOverrides(look, content.background)
  const { look: _stale, ...rest } = content
  return overrides ? { ...rest, look: overrides } as LiveContent : rest as LiveContent
}
