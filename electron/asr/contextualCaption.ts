import { verseToText } from '../../shared/scriptureText'
import { EN_NUMBER_WORDS } from '../../shared/spokenNumbers'

type CaptionInput = {
  raw: string
  corrected: string
  display?: string
  isFinal: boolean
  reading?: string | readonly string[]
  previous?: string
}

const word = /[\p{L}\p{M}\p{N}]+(?:[’'][\p{L}\p{M}\p{N}]+)*/gu
const words = (text: string) => text.toLowerCase().match(word) ?? []
const protectedWords = new Set([
  ...Object.keys(EN_NUMBER_WORDS),
  ...'first second third thousand million chapter verse verses next previous back forward slide page return repeat go stop no not never pray'.split(' ')
])
const protectedWord = (w: string) => protectedWords.has(w) || /\d/.test(w)

function recase(original: string, replacement: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase()
  if (original[0] === original[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1)
  return replacement
}

// The provider's display version preserves punctuation and casing. Carry over
// only aligned, local teaching fixes. A ledger entry can be an entire citation
// selected by the operator, which is never a replacement for the spoken line.
function taughtDisplay({ raw, corrected, display, isFinal }: CaptionInput): string {
  const text = display ?? raw
  if (raw === corrected) return text
  const source = [...text.matchAll(word)]
  const rawWords = words(raw)
  const target = corrected.match(word) ?? []
  if (source.length !== rawWords.length || source.some((m, i) => m[0].toLowerCase() !== rawWords[i])) return text
  if (!target.length || target.length > source.length) return text
  let out = '', cursor = 0, i = 0
  for (const [j, next] of target.entries()) {
    const original = source[i][0]
    const key = next.toLowerCase()
    let end = i
    if (rawWords[i] !== key) {
      // A name or taught book can be several microphone words. Rejoin
      // the unchanged sequence at the next word, with a bounded search.
      const max = Math.min(i + 5, source.length - (target.length - j))
      while (end < max && rawWords[end + 1] !== target[j + 1]?.toLowerCase()) end++
      if (protectedWord(key)) return text
      for (let k = i; k <= end; k++) {
        // A known name such as "Pastor I owe to me one" can end in "one".
        const name = k === end && k - i >= 3 && rawWords[k] === 'one' &&
          /^(pastor|brother|sister|bishop|reverend)$/.test(rawWords[i - 1]) && /^[A-Z][a-z]{4}/.test(next)
        if (protectedWord(rawWords[k]) && !name) return text
      }
      if (end > i && /[^\p{L}\p{M}\s’']/u.test(text.slice(source[i].index, source[end].index))) return text
    }
    if ((isFinal || end < source.length - 1) && (rawWords[i] !== key || next !== key)) {
      out += text.slice(cursor, source[i].index) + recase(original, next)
      cursor = source[end].index + source[end][0].length
    }
    i = end + 1
  }
  return i === source.length ? out + text.slice(cursor) : text
}

// Being a homophone is never enough. These are candidates only when a
// distinctive run of nearby words agrees with the active reading.
const fold = (w: string) => w.replace(/ph/g, 'f').replace(/th/g, 't').replace(/ng(?=s?$)/, 'n').replace(/ck/g, 'k')
const sounds = new Map<string, string>()
for (const group of [
  'place plays', 'healed hill', 'want wand', 'son sun', 'reign rain rein',
  'reigns rains reins', 'peace piece', 'soul sole', 'whole hole hold', 'hear here',
  'stronghold stronghole', 'strongholds strongholes',
  'prophet profit', 'weight wait', 'right write rite', 'bread bred',
  'life live', 'faith fate', 'grace grays', 'heart hart', 'things tins tings thins'
]) {
  for (const w of group.split(' ')) sounds.set(fold(w), group)
}

function sound(w: string): string {
  const key = fold(w)
  return sounds.get(key) ?? key
}

type Position = { verse: string[]; at: number; original: string }
function readingIndex(reading: CaptionInput['reading']) {
  const positions = new Map<string, Position[]>()
  const rows = typeof reading === 'string' ? [reading] : reading ?? []
  for (const text of rows.slice(0, 3)) {
    const original = verseToText(text).match(word) ?? []
    const verse = original.map(w => w.toLowerCase())
    for (const [at, w] of verse.entries()) {
      if (w.length < 3 || protectedWord(w)) continue
      const key = sound(w)
      const matches = positions.get(key) ?? []
      matches.push({ verse, at, original: original[at] })
      positions.set(key, matches)
    }
  }
  return positions
}

const weakAnchor = /^(this|that|these|those|your|from|they|into|with|have|will|shall|then|when|there|them|their|unto|said|what|thou|thee)$/
function readingWord(heard: string[], i: number, index: Map<string, Position[]>, width = 1) {
  if (!index.size || protectedWord(heard[i])) return
  // A dropped h in "Hast thou …" can leave "as". Only propose that
  // direction, with the same exact quote evidence as any other candidate.
  const short = width === 1 && heard[i] === 'as' && heard[i + 1] === 'thou'
  if (!short && heard[i].length < 3) return
  const current = width === 1 ? heard[i] : heard[i] + heard[i + 1]
  let answer: string | undefined
  for (const { verse, at, original } of index.get(short ? 'hast' : sound(current)) ?? []) {
    // If we have both sides of the candidate, both must agree. A long
    // lead-in must not turn "a piece of bread" into "a peace of bread".
    if (heard[i - 1] && verse[at - 1] && heard[i - 1] !== verse[at - 1]) continue
    if (heard[i + width] && verse[at + 1] && heard[i + width] !== verse[at + 1]) continue
    let anchors = 0, distinctive = false
    for (const direction of [-1, 1]) {
      const edge = direction === 1 ? i + width - 1 : i
      for (let d = direction; Math.abs(d) <= 5; d += direction) {
        const w = heard[edge + d]
        if (!w || w !== verse[at + d]) break
        anchors++
        if (w.length > 3 && !weakAnchor.test(w)) distinctive = true
      }
    }
    if (anchors < 3 || !distinctive) continue
    if ((width === 1 && verse[at] === current) || (answer && verse[at] !== answer.toLowerCase())) return
    answer = original
  }
  return answer
}

/** English operator caption only. A new partial is always rendered from its
 * original words. Never feed the result to commands, matching or learning. */
export function contextualCaption(input: CaptionInput): string {
  const text = taughtDisplay(input)
  if (!input.reading?.length && !/\b(?:tins|tings|thins|buy)\b/i.test(text)) return text
  const verses = readingIndex(input.reading)
  const previous = input.previous?.trimEnd()
  const prior = previous && !/[.!?]$/.test(previous) ? words(previous).slice(-5) : []
  return text.replace(/[^.!?;\n]+/g, (clause, offset: number) => {
    const source = [...clause.matchAll(word)]
    const lead = offset === 0 ? prior : []
    const heard = [...lead, ...source.map(m => m[0].toLowerCase())]
    // Let the unstable last word grow. A new draft can revise it in place.
    const stable = input.isFinal || offset + clause.length < text.length ? source.length : source.length - 1
    let cursor = 0, out = ''
    for (let j = 0; j < stable; j++) {
      const i = lead.length + j
      const start = source[j].index
      let replacement: string | undefined
      if (/^(tins|tings|thins)$/.test(heard[i])) {
        if (heard[i + 1] === 'of' || protectedWord(heard[i - 1])) continue
        const right = heard.slice(i + 1, i + 5).join(' ')
        if (/^(all|these|those|such|greater)$/.test(heard[i - 1]) &&
            /^(work together|are possible|through christ|shall be added|will be added|have i (said|spoken|written)|i have (said|spoken|written))\b/.test(right)) {
          replacement = 'things'
        }
      }
      replacement ??= readingWord(heard, i, verses)
      if (!replacement && j + 1 < stable && !protectedWord(heard[i + 1]) &&
          /^\s+$/.test(clause.slice(start + source[j][0].length, source[j + 1].index))) {
        if (heard[i] === 'buy' && /^bulls?$/.test(heard[i + 1]) &&
            /\b(?:open(?: up)?|turn (?:to|in)) (?:your|our|the)$/.test(heard.slice(Math.max(0, i - 3), i).join(' '))) {
          replacement = heard[i + 1] === 'bulls' ? 'Bibles' : 'Bible'
        } else replacement = readingWord(heard, i, verses, 2)
        if (replacement) j++
      }
      if (!replacement) continue
      const end = source[j].index + source[j][0].length
      out += clause.slice(cursor, start) + recase(clause.slice(start, end), replacement)
      cursor = end
    }
    return out + clause.slice(cursor)
  })
}
