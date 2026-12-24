import { describe, expect, it } from 'vitest';
import { maskSpeech, SPEECH_MASK as box } from './speechMask';
import { wordsOf, referenceRanges } from '../design/screens/transcript/words';

describe('operator speech masking', () => {
  it('hides the whole word, including the suffix the recogniser kept', () => {
    expect(maskSpeech('“F*cked off, f*ckless.”')).toBe('“' + box + ' off, ' + box + '.”');
  });
  it.each(['FuCk', 'shit', 'asshole', 'f**k', 'fu**', 'f***ing', 'sh**', 'b*tch', '****', 'f●ck', 'b!tch', 's##t', 'f.cked', 'sh_t', 'F.U.C.K.', 'f–ck'])('masks %s in running text', (word) => {
    const punctuation = word.endsWith('.') ? '.' : '';
    expect(maskSpeech('before ' + word + ' after')).toBe('before ' + box + punctuation + ' after');
  });
  it('keeps ordinary words, verse numbers, and nearby punctuation', () => {
    const input = 'Stephen, full of the Spirit. Acts 6:8. Passage, class, assignment, grace, hell, #1.';
    expect(maskSpeech(input)).toBe(input);
    expect(maskSpeech('Today—f*ck—tomorrow')).toBe('Today—' + box + '—tomorrow');
    expect(maskSpeech('What?sh**!')).toBe('What?' + box + '!');
  });
  it('holds a trailing risky guess until the recogniser disambiguates it', () => {
    for (const guess of ['f', 'fu', 'fuc', 'fu**', 'shi', 'sh*', 'sh**']) {
      expect(maskSpeech('we heard ' + guess, true)).toBe('we heard ' + box);
    }
    expect(maskSpeech('Stephen, full', true)).toBe('Stephen, full');
    expect(maskSpeech('The ship', true)).toBe('The ship');
  });
  it('masks before measuring a line, preserving nearby references and source data', () => {
    const spoken = { lines: [{ id: 1, text: 'f*cked, John 3:16' }], partial: 'another fu' };
    const words = wordsOf(spoken);
    expect(words.map(w => w.text)).toEqual([box + ',', 'John', '3:16', 'another', box]);
    expect(referenceRanges(maskSpeech(spoken.lines[0].text))).toEqual([[3, 12]]);
    expect(words.filter(w => w.ref).map(w => w.text)).toEqual(['John', '3:16']);
    expect(spoken.lines[0].text).toBe('f*cked, John 3:16');
    expect(spoken.partial).toBe('another fu');
  });
});
