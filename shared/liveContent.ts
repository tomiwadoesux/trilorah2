import { capitalizeScriptureNames } from './scriptureNames'
import type { LookSettings } from './looks'

/**
 * What is on the projector that is not a Bible verse.
 *
 * Verses have had a wire from the app to the output windows since the first
 * build (`on-verse-detected`). Songs never did: pressing "go live" on a song
 * section moved it from the preview box to the live box INSIDE the app and
 * told nobody else, so the operator's screen said a chorus was up while the
 * congregation looked at whatever was there before. This is the payload for
 * the wire that fixes that.
 *
 * Deliberately small. Pictures — imported slides, media — already travel on
 * `show-media` as a file path, and the output window paints them full-bleed;
 * a second channel for the same pixels would be two paths that can disagree
 * about what is on the wall. So this carries only what has no path: words.
 *
 * Shared by main (which remembers it, so a projector window opened
 * mid-service shows what is live), the app (which sends it) and the output
 * window (which draws it), using the same display casing on each surface.
 */

export interface LiveSong {
  id?: string
  kind: 'song'
  title: string
  /** The section — "Verse 2", "Chorus". For the operator; the wall draws only
   *  the words and the song's name. */
  label: string
  /** One slide's worth of lines. The app decides the split; the projector
   *  draws what it is handed and breaks nothing further. */
  lines: string[]
  /** The library song this came from, so main can find the look it remembers. */
  songId?: string
  /** A background this one row carries (a file URL), over the song's look. */
  background?: string
  /**
   * What the wall overrides while this is up — the song's look with the row's
   * background on top — resolved by main (electron/output/songLook.ts) so the
   * output only ever spreads it over its settings. Never set by the sender.
   */
  look?: LookSettings
}

export interface LiveSlide {
  id?: string
  kind: 'slide'
  title: string
  subtitle?: string
  align?: 'left' | 'center' | 'right'
  body?: string
  label?: string
  lines?: string[]
  path?: string
  background?: string
  look?: LookSettings
}

export type LiveContent = LiveSong | LiveSlide

/** Also covers restored slides and announcements sent by the paired remote. */
export function formatLiveContent<T extends LiveContent>(content: T): T {
  return {
    ...content,
    title: capitalizeScriptureNames(content.title),
    ...(content.label ? { label: capitalizeScriptureNames(content.label) } : {}),
    ...(content.lines?.length ? { lines: capitalizeScriptureNames(content.lines.join('\n')).split('\n') } : {}),
    ...(content.kind === 'slide' && content.body ? { body: capitalizeScriptureNames(content.body) } : {}),
    ...(content.kind === 'slide' && content.subtitle ? { subtitle: capitalizeScriptureNames(content.subtitle) } : {}),
  }
}
