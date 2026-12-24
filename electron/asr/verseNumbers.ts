import { EN_NUMBER_WORDS, parseSpokenNumber } from '../../shared/spokenNumbers'

export type VerseNumber = {
  verse: number
  evidence: 'single' | 'repeat' | 'unitEcho' | 'pair' | 'isolated'
  // A number immediately before "verse" is useful only if the main
  // recognizer independently supplies the same chapter and a book.
  chapter?: number
  endVerse?: number
}

// Keep unknown speech in the grammar. A closed list of only numbers
// forces the decoder to turn even commentary into possible references.
export function verseGrammar(): string[] {
  const words = Object.keys(EN_NUMBER_WORDS)
  const spell = (n: number): string => words.find(w => EN_NUMBER_WORDS[w] === n)
    ?? spell(n - n % 10) + ' ' + spell(n % 10)
  const numbers = Array.from({ length: 99 }, (_, i) => spell(i + 1))
  return ['[unk]', ...numbers.map(n => 'verse ' + n), ...numbers.map(n => 'in verse ' + n)]
}

/** Read the first explicit verse cue once per utterance. Vosk partials
 * replace each other. Wait through a split tens word or a revised digit. */
export class VerseNumberTracker {
  private last = 0
  private since = 0
  private sent: VerseNumber['evidence'] | undefined

  update(text: string, final: boolean, ms: number, result?: { conf: number }[]): VerseNumber | undefined {
    const words = text.split(' ')
    const marker = words.indexOf('verse')
    const n = marker < 0 ? null : parseSpokenNumber(words, marker + 1)
    if (this.last !== (n?.value ?? 0)) {
      this.last = n?.value ?? 0
      this.since = ms
      this.sent = undefined
    }
    let cue: VerseNumber | undefined
    if (n && n.value > 0 && n.value < 100 && ms - this.since >= 256) {
      const end = marker + 1 + n.consumed
      const repeat = words[end] === 'in' && words[end + 1] === 'verse'
      const echo = n.consumed === 2 && words[marker - 1] === 'in' && words[marker - 2] === words[end - 1]
      const second = repeat ? parseSpokenNumber(words, end + 2) : null
      // Require a previous stable draft and high scores on BOTH the
      // keyword and number. These scores alone never open a passage.
      const isolated = final && this.sent === 'single' && end === words.length &&
        words.slice(0, marker).every(w => w === '[unk]' || w === 'in') &&
        result?.length === words.length && result.slice(marker).every(w => w.conf >= 0.95)
      const evidence = isolated ? 'isolated' : second?.value === n.value ? 'pair' : repeat ? 'repeat' : echo ? 'unitEcho' : 'single'
      const prefix = parseSpokenNumber(words, 0)
      const chapter = prefix && prefix.consumed === marker ? prefix.value : undefined
      // The restricted vocabulary decodes "to" as "two". A lone
      // homophone is never an endpoint. Require the second verse cue.
      const rangeCue = chapter && words[end] === 'two' && (!words[end + 1] || words[end + 1] === 'verse')
      // "twenty" alone may still turn into "twenty nine".
      const complete = repeat || rangeCue || (!parseSpokenNumber(words, end) &&
        (n.value % 10 !== 0 || final || ms - this.since >= 768))
      const stronger = this.sent === 'single' && evidence !== 'single' || this.sent !== 'pair' && evidence === 'pair'
      if (complete && (!second || second.value === n.value) && (!this.sent || stronger)) {
        cue = { verse: n.value, evidence, ...(chapter ? { chapter } : {}) }
        this.sent = evidence
      }
      if (final && rangeCue && words[end + 1] === 'verse') {
        const through = parseSpokenNumber(words, end + 2)
        if (through && through.value > n.value && this.sent === 'single' &&
            words.slice(end + 2 + through.consumed).every(word => word === '[unk]')) {
          cue = { verse: n.value, chapter, endVerse: through.value, evidence: 'single' }
        }
      }
    }
    if (final) {
      this.last = 0
      this.sent = undefined
    }
    return cue
  }
}
