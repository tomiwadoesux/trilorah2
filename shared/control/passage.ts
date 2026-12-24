import type { ControlVerse } from './schema'

/** The same reference can be staged again with a different range, translation or wording. */
export function samePassage(a: ControlVerse | null, b: ControlVerse | null): boolean {
  return !!a && !!b && a.book === b.book && a.chapter === b.chapter && a.verse === b.verse
    && (a.endVerse ?? a.verse) === (b.endVerse ?? b.verse)
    && a.version === b.version && a.text === b.text
}

/** App searches and songs carry a title in book and the app name in version. */
export function passageVersion(item?: ControlVerse | null): string | undefined {
  return item && item.chapter > 0 ? item.version?.trim() || undefined : undefined
}

export function passageReference(item?: ControlVerse | null): string | null {
  if (!item) return null
  if (!item.chapter) return item.book
  const end = item.endVerse && item.endVerse !== item.verse ? '–' + item.endVerse : ''
  return item.book + ' ' + item.chapter + (item.verse ? ':' + item.verse + end : '')
}
