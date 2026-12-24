import { DatabaseSync } from 'node:sqlite'
import type { QuoteMatcher } from '../../electron/engine/quoteMatcher'

/** Exercise the desktop quote loader against the same local editions. */
export function loadLocalIndex(matcher: QuoteMatcher): boolean {
  const db = new DatabaseSync('bible.db', { readOnly: true })
  try { return matcher.loadIndex(db) }
  finally { db.close() }
}
