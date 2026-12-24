/** Presentation only. Matching, voice commands and the Bible keep their own text. */
export const SPEECH_MASK = '\u25ac';
export const SPEECH_MASK_EM = 2.65;

// Whole spoken words only. Keep sermon vocabulary such as "hell", "passage",
// "assurance" and "full of the Spirit" intact. Group inflections in one block.
const explicit = /^(?:(?:mother|mutha|un)?f[uv]ck(?:s|ed|er(?:s)?|ing|in|less|able|up|wit|face|head|off|ery|inghell)?|(?:bull|horse|bat|dip|holy|dog|chicken)?shit(?:s|ty|ting|ted|head(?:s)?|less|face(?:d)?|show)?|bitch(?:es|y|ing|ed)?|ass(?:holes?|hats?|wipes?)?|arseholes?|badass|dumbass|jackass|bastards?|cunts?|dick(?:s|heads?)?|cock(?:s|suckers?)?|puss(?:y|ies)|pricks?|tits?|twats?|wankers?|douche(?:bags?)?|piss(?:es|ed|ing)?|(?:god)?damn(?:it|ed|ing)?|whores?|sluts?|nigg(?:as?|ers?)|faggots?|mierda|put[ao]s?|pendej[ao]s?|coño|joder)$/iu;

// The recogniser can return asterisks or bullets inside a word, including
// unrecognisable endings. Remove the ENTIRE token, including any suffix.
const tokens = /[\p{L}\p{M}\p{N}*#•●✱∗@$]+(?:[._!–—-]+[\p{L}\p{M}\p{N}*#•●✱∗@$]+)*/gu;
const masked = /[*#•●✱∗]{2,}|[\p{L}\p{N}][*#•●✱∗][\p{L}\p{N}]|^[\p{L}]{1,2}[*#•●✱∗]$|^[*•●✱∗](?:uck|hit|itch|unt|ick|ss)\b/iu;
// Recognisers sometimes use a dash or dot in place of a vowel.
const missingVowel = /^(?:f[._–—-]+ck\w*|sh[._–—-]+t\w*|b[._–—-]+tch\w*|c[._–—-]+nt\w*|d[._–—-]+ck\w*|[a@][._–—-]+ss\w*)$/i;
const unfinished = /^(?:f(?:[uv]c?)?|s(?:hi?)?|b(?:it?c?)?|c(?:un?|oc?)?|d(?:ic?)?|p(?:is?|uss?)?|nigg?|assho?l?|bullshi?|motherf(?:uc?)?)$/i;

function blocked(token: string, lastGuess: boolean) {
  if (/^[a-z]+$/i.test(token)) return explicit.test(token) || (lastGuess && unfinished.test(token));
  if (missingVowel.test(token)) return true;
  if (masked.test(token) && !/[._!–—-]/.test(token)) return true;
  const word = token.replace(/[._–—-]/g, '').replace(/[@4]/g, 'a').replace(/\$/g, 's')
    .replace(/[1!]/g, 'i').replace(/0/g, 'o').replace(/3/g, 'e');
  return explicit.test(word) || (lastGuess && unfinished.test(word));
}

/** No source letters in DOM text, tooltip strings or accessibility labels.
 * Short ambiguous prefixes are held only at the moving end of interim speech. */
export function maskSpeech(text: string, partial = false): string {
  const tail = partial ? text.search(/[\p{L}\p{N}][^\p{L}\p{N}]*$/u) : -1;
  return text.replace(tokens, (token: string, at: number) => {
    const lastGuess = tail >= at && tail < at + token.length;
    if (blocked(token, lastGuess)) return SPEECH_MASK;
    // A punctuation-separated pair may be two ordinary words, only one flagged.
    if (/[._!–—-]/.test(token)) {
      return token.replace(/[^._!–—-]+/g, (part: string) => blocked(part, false) ? SPEECH_MASK : part);
    }
    return token;
  });
}
