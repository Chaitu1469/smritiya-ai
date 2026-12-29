export type LanguageAvailabilityTier = 'full' | 'limited' | 'translation_assisted'
export type LanguageTestedStatus = 'verified_live' | 'partially_tested' | 'not_yet_validated'

export interface LanguageOption {
  code: string
  label: string
  nativeName: string
  script: string
  dir: 'ltr' | 'rtl'
  supportsCloning: boolean
  supportsBulbul: boolean
  supports105bNative: boolean
  supportsMayura: boolean
  supportsSaaras: boolean
  supportsTranslate: boolean
  supportsVision: boolean
  supportsTransliteration: boolean
  availabilityTier: LanguageAvailabilityTier
  testedStatus: LanguageTestedStatus
  limitations?: string
}

export const ALL_23_LANGUAGES: LanguageOption[] = [
  { code: 'hi-IN', label: 'Hindi', nativeName: 'हिन्दी', script: 'Devanagari', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'bn-IN', label: 'Bengali', nativeName: 'বাংলা', script: 'Bengali', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'kn-IN', label: 'Kannada', nativeName: 'ಕನ್ನಡ', script: 'Kannada', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'ml-IN', label: 'Malayalam', nativeName: 'മലയാളം', script: 'Malayalam', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'mr-IN', label: 'Marathi', nativeName: 'मराठी', script: 'Devanagari', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'od-IN', label: 'Odia', nativeName: 'ଓଡ଼ିଆ', script: 'Odia', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live', limitations: 'API maps od-IN (REST STT/TTS/IVC/Translate) and or-IN (Realtime WS/Dictate) automatically.' },
  { code: 'pa-IN', label: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', script: 'Gurmukhi', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'ta-IN', label: 'Tamil', nativeName: 'தமிழ்', script: 'Tamil', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'te-IN', label: 'Telugu', nativeName: 'తెలుగు', script: 'Telugu', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'en-IN', label: 'English (India)', nativeName: 'English', script: 'Latin', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'gu-IN', label: 'Gujarati', nativeName: 'ગુજરાતી', script: 'Gujarati', dir: 'ltr', supportsCloning: true, supportsBulbul: true, supports105bNative: true, supportsMayura: true, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: true, availabilityTier: 'full', testedStatus: 'verified_live' },
  { code: 'as-IN', label: 'Assamese', nativeName: 'অসমীয়া', script: 'Bengali-Assamese', dir: 'ltr', supportsCloning: true, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'limited', testedStatus: 'partially_tested', limitations: 'Supports Voice Cloning, STT, Translate & Vision. No Bulbul preset; conversations use translation-assisted routing.' },
  { code: 'ur-IN', label: 'Urdu', nativeName: 'اردو', script: 'Perso-Arabic', dir: 'rtl', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; text-only translation-assisted replies (RTL).' },
  { code: 'ne-IN', label: 'Nepali', nativeName: 'नेपाली', script: 'Devanagari', dir: 'ltr', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; text-only translation-assisted replies.' },
  { code: 'kok-IN', label: 'Konkani', nativeName: 'कोंकणी', script: 'Devanagari', dir: 'ltr', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; text-only translation-assisted replies.' },
  { code: 'ks-IN', label: 'Kashmiri', nativeName: 'کٲشُر', script: 'Perso-Arabic', dir: 'rtl', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; text-only translation-assisted replies (RTL).' },
  { code: 'sd-IN', label: 'Sindhi', nativeName: 'سنڌي', script: 'Devanagari / Perso-Arabic', dir: 'rtl', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; sarvam-translate:v1 emits Devanagari script.' },
  { code: 'sa-IN', label: 'Sanskrit', nativeName: 'संस्कृतम्', script: 'Devanagari', dir: 'ltr', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; text-only translation-assisted replies.' },
  { code: 'sat-IN', label: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', script: 'Ol Chiki', dir: 'ltr', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; requires Ol Chiki font support on device.' },
  { code: 'mni-IN', label: 'Manipuri', nativeName: 'মৈতৈলোন্', script: 'Meetei Mayek', dir: 'ltr', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; sarvam-translate:v1 emits Meetei Mayek script.' },
  { code: 'brx-IN', label: 'Bodo', nativeName: 'बड़ो', script: 'Devanagari', dir: 'ltr', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; text-only translation-assisted replies.' },
  { code: 'mai-IN', label: 'Maithili', nativeName: 'मैथिली', script: 'Devanagari', dir: 'ltr', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; text-only translation-assisted replies.' },
  { code: 'doi-IN', label: 'Dogri', nativeName: 'डोगरी', script: 'Devanagari', dir: 'ltr', supportsCloning: false, supportsBulbul: false, supports105bNative: false, supportsMayura: false, supportsSaaras: true, supportsTranslate: true, supportsVision: true, supportsTransliteration: false, availabilityTier: 'translation_assisted', testedStatus: 'partially_tested', limitations: 'No Bulbul TTS or Voice Cloning yet; text-only translation-assisted replies.' },
]

// Preserve existing 12 voice-cloning-capable default list for cloning/TTS screens
export const SUPPORTED_LANGUAGES: LanguageOption[] = ALL_23_LANGUAGES.filter((l) => l.supportsCloning)

export const FULL_SPEECH_LANGUAGES: LanguageOption[] = ALL_23_LANGUAGES.filter((l) => l.supportsBulbul)

export const STT_LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'unknown',
    label: 'Auto-Detect Language',
    nativeName: 'Auto',
    script: 'Mixed',
    dir: 'ltr',
    supportsCloning: false,
    supportsBulbul: false,
    supports105bNative: false,
    supportsMayura: false,
    supportsSaaras: true,
    supportsTranslate: false,
    supportsVision: false,
    supportsTransliteration: false,
    availabilityTier: 'full',
    testedStatus: 'verified_live',
  },
  ...ALL_23_LANGUAGES,
]

export function getLanguageOption(code: string): LanguageOption | undefined {
  if (!code) return undefined
  const canon = code === 'or-IN' ? 'od-IN' : code
  return ALL_23_LANGUAGES.find((l) => l.code === canon)
}

export function getLanguageLabel(code: string): string {
  if (!code || code === 'unknown' || code === 'auto') return 'Auto-Detect'
  const match = getLanguageOption(code)
  if (!match) return code
  if (match.label.toLowerCase().includes(match.nativeName.toLowerCase())) {
    return match.label
  }
  return `${match.label} (${match.nativeName})`
}

export function getLanguageDir(code: string): 'ltr' | 'rtl' {
  return getLanguageOption(code)?.dir ?? 'ltr'
}

export function getLanguageTierBadge(option: LanguageOption): string {
  if (option.availabilityTier === 'full') return 'Full speech & LLM'
  if (option.availabilityTier === 'limited') return 'Voice clone · assisted LLM'
  return 'STT & translate · text-only'
}
