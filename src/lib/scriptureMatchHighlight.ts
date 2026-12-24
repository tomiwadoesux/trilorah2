import { verseToText } from './scriptureText';
const STOP = new Set('about after again before being could every first have into just more said says shall should some than that their them then there these they this those unto very were what when where which while will with words would your'.split(' '));
const normalized = (value: string) => value.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]/g, '');
/** Highlight concrete wording shared with the query; never imply a semantic match is an exact quote. */
export function scriptureMatchParts(raw: string, heard: string, evidence: string[] = []): { text: string; match: boolean }[] {
  const text = verseToText(raw);
  const terms = new Set(`${heard} ${evidence.join(' ')}`.split(/\s+/).map(normalized).filter(word => word.length >= 4 && !STOP.has(word)));
  return text.split(/(\b[\w’']+\b)/).filter(Boolean).map(part => ({ text: part, match: terms.has(normalized(part)) }));
}

/** Put shared wording in view even when a search result starts a verse earlier. */
export function scriptureMatchExcerpt(raw: string, heard: string, evidence: string[] = []): string {
  const text = verseToText(raw);
  const parts = scriptureMatchParts(text, heard, evidence);
  const first = parts.findIndex(part => part.match);
  if (first < 0) return text;
  const prefix = parts.slice(0, first).map(part => part.text).join('');
  const wordsBefore = [...prefix.matchAll(/\S+/g)];
  const start = wordsBefore.length > 6 ? wordsBefore[wordsBefore.length - 6].index! : 0;
  return (start > 0 ? '… ' : '') + text.slice(start);
}

const words = (text: string) => [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu)]
  .map(m => ({ key: m[0].normalize().toLowerCase().replace(/['’]/g, ''), start: m.index!, end: m.index! + m[0].length }));
const bridge = new Set('all and are but for from had has hath her here him his how its just let man now our out say she the was who why you'.split(' '));
const negation = /^(?:no|not|never|neither|nor|without|cannot|cant|wont|isnt|arent|wasnt|werent|dont|doesnt|didnt|wouldnt|shouldnt|couldnt)$/;
const gaps = [[1, 0], [0, 1], [1, 1], [2, 0], [0, 2]];

/**
 * One phrase for a caught reading, in the operator's translation. Unlike a
 * search result, scattered terms are not a quotation. Allow a few missing
 * words in a well-supported phrase, never joining separate story clues.
 * Only slice Bible text. Recognizer wording must never enter the verse.
 */
export function caughtPhrase(raw: string, evidence?: readonly string[]) {
  if (!evidence?.length) return null;
  const text = verseToText(raw);
  const verse = words(text);
  let best: { start: number; end: number; score: number } | undefined;
  for (const phrase of evidence) {
    const heard = words(phrase).slice(-64);
    if (heard.length < 2) continue;
    for (let start = 0; start < verse.length; start++) {
      for (let from = 0; from < heard.length; from++) {
        if (verse[start].key !== heard[from].key) continue;
        let i = start, j = from, hits = 0, skipped = 0;
        const content = new Set<string>();
        while (i < verse.length && j < heard.length && verse[i].key === heard[j].key) {
          const key = verse[i].key;
          hits++;
          if (key.length >= 3 && !STOP.has(key) && !bridge.has(key) && !negation.test(key)) content.add(key);
          const enough = skipped ? hits >= 4 && content.size >= 2 : content.size >= 2 || (hits >= 4 && content.size >= 1);
          const score = hits * 3 - skipped;
          if (enough && (!best || score > best.score)) best = { start, end: i, score };
          i++;
          j++;
          if (i >= verse.length || j >= heard.length) break;
          if (verse[i].key === heard[j].key) continue;
          const gap = gaps.find(([v, h]) => skipped + v + h <= 3 &&
            verse[i + v] && verse[i + v].key === heard[j + h]?.key &&
            !verse.slice(i, i + v).some(w => negation.test(w.key)) &&
            !heard.slice(j, j + h).some(w => negation.test(w.key)));
          if (!gap) break;
          skipped += gap[0] + gap[1];
          i += gap[0];
          j += gap[1];
        }
      }
    }
  }
  if (!best) return null;
  const start = verse[best.start].start, end = verse[best.end].end;
  // Three lines in the compact card. Keep the phrase visible even when
  // the preacher starts reading near the end of a longer passage.
  const before = best.start > 8 ? '… ' + text.slice(verse[best.start - 4].start, start) : text.slice(0, start);
  return { before, match: text.slice(start, end), after: text.slice(end), full: text };
}
