/**
 * A direction for the operator to browse. It deliberately has no verse,
 * version, preview text or display ID, and can never be a VerseDetection.
 */
export type ScriptureScope = {
  book: string
  title: string
  evidence: string[]
} & ({ scope: 'book'; chapter?: never } | { scope: 'chapter'; chapter: number })

export function scopeLabel(scope: ScriptureScope): string {
  return scope.scope === 'chapter' ? scope.book + ' ' + scope.chapter : scope.book
}
