import { describe, expect, it } from 'vitest';
import { caughtPhrase, scriptureMatchParts, scriptureMatchExcerpt } from './scriptureMatchHighlight';
describe('matching words in a suggested passage', () => {
  it('preserves all displayed text and highlights distinctive shared words', () => {
    const text = 'Yet not I, but the grace of God which was with me.';
    const parts = scriptureMatchParts(text, "He said it is not me, but the grace");
    expect(parts.map(part => part.text).join('')).toBe(text);
    expect(parts.filter(part => part.match).map(part => part.text)).toEqual(['grace']);
  });
  it('does not color an entire semantic result as an exact quotation', () => {
    const parts = scriptureMatchParts('Be strong and of a good courage.', 'do not be afraid');
    expect(parts.some(part => part.match)).toBe(false);
  });
});

it('brings shared wording near the start of a long result without changing it', () => {
  const text = 'For I am the least of the apostles, that am not meet to be called an apostle, because I persecuted the church of God. But by the grace of God I am what I am.';
  const excerpt = scriptureMatchExcerpt(text, 'the grace of God');
  expect(excerpt).toContain('grace of God I am what I am.');
  expect(excerpt.startsWith('… ')).toBe(true);
  expect(text.endsWith(excerpt.slice(2))).toBe(true);
  expect(excerpt.split('grace')[0].trim().split(/\s+/).length).toBeLessThanOrEqual(7);
});

describe('emphasis on the operator’s catch card', () => {
  const john = 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.';
  it('shows one coherent phrase in the selected Bible, without inserting speech', () => {
    const heard = ['he gave us his only Son'];
    const kjv = caughtPhrase(john, heard)!;
    expect(kjv.match).toBe('he gave his only begotten Son');
    expect(kjv.before + kjv.match + kjv.after).toBe(john);
    expect(caughtPhrase('For God so loved the world that He gave His one and only Son,', heard)?.match)
      .toBe('He gave His one and only Son');
  });
  it('keeps punctuation, supplied words and accents in a matching phrase', () => {
    expect(caughtPhrase('Then he cried, Lazarus, come forth.', ['lazarus come forth'])?.match).toBe('Lazarus, come forth');
    expect(caughtPhrase('The LORD {is} my shepherd. {shepherd: Heb. keeper}', ['the lord is my shepherd'])?.full)
      .toBe('The LORD is my shepherd.');
    expect(caughtPhrase('Y Jesús lloró.', ['jesús lloró'])?.match).toBe('Jesús lloró');
  });
  it('leaves references, topic clues and filler alone, and never bridges a negation', () => {
    expect(caughtPhrase(john)).toBeNull();
    expect(caughtPhrase(john, ['world', 'son', 'life'])).toBeNull();
    expect(caughtPhrase('And he said unto them, Peace.', ['and he said unto them already'])).toBeNull();
    expect(caughtPhrase('The man was blind.', ['the man was there'])).toBeNull();
    expect(caughtPhrase('Verily, verily, I say unto thee.', ['verily verily'])).toBeNull();
    expect(caughtPhrase('Jesus wept.', ['Jesus wept'])?.match).toBe('Jesus wept');
    expect(caughtPhrase('They shall not have eternal life.', ['they shall have eternal life'])?.match)
      .toBe('have eternal life');
  });
  it('brings late evidence into the compact excerpt and retains the full verse for review', () => {
    const result = caughtPhrase(john, ['but have everlasting life'])!;
    expect(result.before.startsWith('… ')).toBe(true);
    expect(result.match).toBe('but have everlasting life');
    expect(result.full).toBe(john);
  });
});
