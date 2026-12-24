import type { LocalSpeechId } from './speechModels'

// The reference engine also keeps its English aliases for bilingual services.
// Only name Bibles that the local catalogue can supply. Check the database
// again when applying a choice, since installations can differ.
export const serviceLanguages = [
  { code: 'en', name: 'English', locale: 'en-US', bible: 'KJV' },
  { code: 'es', name: 'Español', locale: 'es', bible: 'RVR' },
  { code: 'fr', name: 'Français', locale: 'fr', bible: 'APEE' },
  { code: 'pt', name: 'Português', locale: 'pt-BR', bible: 'AA' },
  { code: 'hi', name: 'हिन्दी · Hindi', locale: 'hi', bible: null },
  { code: 'zh', name: '中文 · Chinese', locale: 'zh-CN', bible: 'CUV' },
] as const
export type ServiceLanguage = typeof serviceLanguages[number]['code']
export type LanguageChoices = Partial<Record<ServiceLanguage, {
  asrLanguage: string
  displayVersion: string
  offlineSpeechModel: LocalSpeechId
}>>

export function currentServiceLanguage(asrLanguage: string, engineLanguage: string) {
  const spoken = asrLanguage.trim().toLowerCase().split(/[-_]/)[0]
  return serviceLanguages.find(l => l.code === spoken && l.code === engineLanguage)?.code
}

/** Separating Han characters also makes spaced CUV text match unspaced speech. */
export function separateHan(text: string): string {
  return text.replace(/\p{Script=Han}/gu, ' $& ')
}

// Service language adjusts which short, common words count as evidence.
// Keep English for code-switching and searches of the same song library.
const commonEnglish = 'the a an and or to of in on is it you i we he she my your our me oh'.split(' ')
const commonWords: Record<string, Set<string>> = {
  en: new Set(commonEnglish),
  es: new Set([...commonEnglish, ...'el la los las un una de del en que y o es a por para con me mi tu'.split(' ')]),
  fr: new Set([...commonEnglish, ...'le la les un une de des du au et ou à dans que est en je tu nous pour'.split(' ')]),
  pt: new Set([...commonEnglish, ...'o a os as um uma de do da em no na que e é por para com eu tu'.split(' ')]),
  hi: new Set([...commonEnglish, ...'और है हैं हम को का की के में से पर एक यह वह'.split(' ')]),
  zh: new Set([...commonEnglish, ...'的了是我你他她它們们也和在有不就都着到']),
}
export const commonSpeechWords = (language: string) => Object.hasOwn(commonWords, language) ? commonWords[language] : commonWords.en
