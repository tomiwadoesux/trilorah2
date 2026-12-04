import fs from 'node:fs'
import path from 'node:path'

/**
 * Which Trilorah this is.
 *
 * - full: the whole app — the wall, media, songs, and the part that drives other apps.
 * - listen: the same engine with no wall of its own, for a church that keeps
 *   EasyWorship, ProPresenter or another app on the projector and wants
 *   Trilorah only to listen, find the verse and put it there. It opens on the
 *   Console, makes no output window, and lists only the taught and API apps
 *   as screens.
 *
 * Decided once at start-up: the TRILORAH_EDITION environment variable in
 * development (`npm run dev:listen`), or the edition.json the Listen
 * installer ships beside the app (electron-builder.listen.yml). Everything
 * else is one code base and one catalogue.
 */
export type Edition = 'full' | 'listen'

let decided: Edition | null = null

export function edition(resourcesPath = (process as { resourcesPath?: string }).resourcesPath): Edition {
  if (decided) return decided
  const fromEnv = (process.env.TRILORAH_EDITION ?? '').trim().toLowerCase()
  if (fromEnv === 'listen' || fromEnv === 'full') return (decided = fromEnv)
  try {
    if (resourcesPath) {
      const raw = JSON.parse(fs.readFileSync(path.join(resourcesPath, 'edition.json'), 'utf8')) as { edition?: unknown }
      if (raw.edition === 'listen') return (decided = 'listen')
    }
  } catch { /* no file: the full app */ }
  return (decided = 'full')
}

export const isListenEdition = (): boolean => edition() === 'listen'

/** What the window and the tray call the app. */
export const editionName = (): string => (isListenEdition() ? 'Trilorah Listen' : 'Trilorah')
