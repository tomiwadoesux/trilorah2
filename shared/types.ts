/**
 * Cross-cutting domain types shared by the Electron engine and (by shape)
 * the renderer. Modules may declare narrower local types; anything that
 * crosses an IPC boundary or a module seam should live here.
 */

export type SegmentType =
  | 'pre-service'
  | 'worship'
  | 'announcements'
  | 'offering'
  | 'sermon'
  | 'altar-call'
  | 'closing'
  | 'prayer'
  | string

export interface ScheduleEntry {
  type: SegmentType
  title?: string
  time?: string
  notes?: string
}

/** A detected scripture reference flowing through the engine. */
export interface ScriptureRecognition {
  suggestionId: string
  source: 'quote' | 'passage' | 'named'
  evidence: string[]
}

export interface VerseDetection {
  book: string
  chapter: number
  verse: number | null
  endVerse?: number | null
  confidence?: number
  source?: string
  isPreview?: boolean
  version?: string
  explicitBook?: boolean
  recognition?: ScriptureRecognition
  /** The reading's words, which main composes onto every detection it sends. */
  text?: string
  verses?: { verse: number; text: string }[]
  /** Set on the preview an operator's own push makes on its way to the wall
      (Go live, a step, a catch sent by reference). Not heard, so not a catch. */
  operatorPush?: boolean
  /** The session moved on by itself — the end of a verse read out, "next",
      "back" — rather than the preacher naming a reference. Still a catch;
      it raises no signal (owner, 2026-10-17). */
  stepped?: boolean
}

/** Payload ScriptureSession emits toward the display layer. */
export interface VerseDisplayPayload {
  book: string | null
  chapter: number | null
  verseStart: number
  verseEnd: number
  rangeEnd?: number
  chunkSize: number
  isPreview: boolean
  version?: string
  /** Moved on by itself, not named (see VerseDetection.stepped). */
  stepped?: boolean
}

export interface TranscriptChunk {
  text: string
  ts: number
  isFinal?: boolean
}

export interface SermonNotePoint {
  title: string
  scriptures?: string[]
  content?: string
}

export interface SermonNotes {
  title?: string
  theme?: string
  points?: SermonNotePoint[]
  definitions?: { term: string; definition: string }[]
  applications?: string[]
  quotes?: string[]
  [key: string]: unknown
}

/** One uncertain moment queued for the end-of-service operator review. */
export interface ReviewItem {
  id: string
  ts: number
  kind: 'detection' | 'correction' | 'quote' | 'segment' | 'miss'
  preacherId?: string
  serviceId?: string
  reason?: 'detected' | 'operator-change' | 'missed'
  heard: string
  proposed: { book: string; chapter: number; verse: number | null } | null
  resolution?: 'confirmed' | 'rejected' | 'amended' | 'skipped'
  amendedTo?: { book: string; chapter: number; verse: number | null }
}

/** Per-preacher adaptation state surfaced to the UI. */
export interface PreacherStats {
  id: string
  name: string
  samples: number
  services: number
  precision: number
  /** Wilson lower bound on precision — the number the auto-mode gate uses. */
  trustLowerBound: number
  autoModeEligible: boolean
  /** Training thermostat: mature profiles stop prompting for corrections. */
  mature: boolean
  correctionsLastService: number
  /** Operator's per-preacher auto-mode switch (only honoured when eligible). */
  autoModeEnabled?: boolean
  /** Services completed since the profile matured; 0 when not mature. */
  servicesSinceMature?: number
}

/** Natural-language commands recognized from the preacher's own speech. */
export type VoiceCommandKind =
  | 'correction-verse'
  | 'correction-chapter'
  | 'navigate-next'
  | 'navigate-previous'
  | 'display-dismiss'
  | 'display-hold'
  | 'version-switch'
  | 'prayer-start'
  | 'prayer-end'

export interface VoiceCommandEvent {
  kind: VoiceCommandKind
  /** The transcript fragment that triggered the command. */
  utterance: string
  /** The accepted instruction inside that fragment, for inline transcript marks. */
  phrase?: string
  /** e.g. corrected verse number, or version code like "KJV". */
  value?: string | number
  ts: number
}

export type ASRStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'error'
  | 'stopped'

/* ------------------------------------------------------------------ */
/* Songs                                                               */
/* ------------------------------------------------------------------ */

/**
 * One block of a song — the unit that goes on a slide.
 *
 * Identical to the parser's own SongSection by design: the importers in
 * electron/songs/import.ts produce this shape and the store keeps it
 * untouched, so a song that survives a round trip through disk still
 * matches the file the church imported line for line.
 */
export interface SongSection {
  label: string
  lines: string[]
}

/**
 * Where a song in the library came from, which is really a question about
 * who is allowed to delete it and whether it may come back.
 *
 * 'imported' — the church's own file (SongSelect, OpenLyrics, plain text).
 * 'seed'     — a public-domain hymn we shipped so the library is not empty
 *              on first run. Deleting one is permanent: the seeder records
 *              the deletion and never re-adds it (see electron/songs/seed.ts).
 * 'manual'   — typed into the app by hand.
 */
export type SongOrigin = 'imported' | 'seed' | 'manual'

/**
 * What the other presentation apps keep about a song beyond its words, and
 * what Trilorah had no place for until the import work of November 2026.
 * Every field is optional: a song typed in by hand has none of them, and an
 * import carries only what its source actually held.
 */
export interface SongDetails {
  /**
   * The order the sections are sung in, as indexes into `sections`, so a
   * chorus written once can be played four times without four copies. Absent
   * means `sections` is already the order. Only kept while every index is
   * valid; an edit that changes the sections' shape drops it (see store).
   */
  arrangement?: number[]
  /** "Communion", "Christmas", "Fast" — the library's own categories. */
  tags?: string[]
  /** The hymnal, and the hymn's number in it; hymnal churches find songs by these. */
  songbook?: string
  number?: string
  /** For the operator or band: a key change, who leads it, when to cut the bridge. */
  notes?: string
  /** "The one that goes…" — other titles or the first line, for searching. */
  alternateTitles?: string[]
  /** Who administers the copyright, for the CCLI footer. */
  administrator?: string
  /** A named look (theme) the song remembers, overriding the default. */
  lookId?: string
}

/**
 * A song as the library stores it.
 *
 * This is the one canonical shape, and it has to reconcile three that grew
 * separately: the parser's ImportedSong (authors[], ccliNumber, sections),
 * the old Songs screen's flat `lyrics` string, and the design prototype's
 * `author` + `verses[]`. It stays close to ImportedSong — that is the shape
 * with real data behind it — and adds only identity and provenance. The
 * renderer flattens to whatever it needs to draw; nothing flattens on the
 * way in, because the section labels are what make a slide a slide.
 */
export interface Song extends SongDetails {
  id: string
  title: string
  /** Every credited author, in file order. The UI that wants one joins them. */
  authors?: string[]
  /** CCLI song number, when the source file carried one. */
  ccliNumber?: string
  copyright?: string
  sections: SongSection[]
  /** Original imported arrangement, retained when slides are edited. */
  originalSections?: SongSection[]
  createdAt: number
  updatedAt: number
  origin: SongOrigin
  /**
   * Stable key for a seeded hymn (e.g. 'amazing-grace'), so a deletion can be
   * remembered across restarts even though the row itself is gone. Only set
   * when origin is 'seed'.
   */
  seedKey?: string
}

/** The fields a caller may change on an existing song. */
export type SongPatch = Partial<Pick<Song, 'title' | 'authors' | 'ccliNumber' | 'copyright' | 'sections'> & SongDetails>

/**
 * One title that arrived more than once in an import.
 *
 * Imports never drop or overwrite: a church that exports the same song twice
 * from SongSelect gets both copies and this report, so a human decides which
 * one is the good one. `ids` lists every song in the library now sharing the
 * normalised title, existing rows included.
 */
export interface SongDuplicate {
  title: string
  ids: string[]
}

export interface SongImportResult {
  imported: Song[]
  duplicates: SongDuplicate[]
}
