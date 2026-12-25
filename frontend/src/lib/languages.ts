export interface LanguageOption {
  code: string
  label: string
  nativeName: string
  supportsCloning: boolean
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'te-IN', label: 'Telugu', nativeName: 'తెలుగు', supportsCloning: true },
  { code: 'hi-IN', label: 'Hindi', nativeName: 'हिन्दी', supportsCloning: true },
  { code: 'en-IN', label: 'English (India)', nativeName: 'English', supportsCloning: true },
  { code: 'ta-IN', label: 'Tamil', nativeName: 'தமிழ்', supportsCloning: true },
  { code: 'kn-IN', label: 'Kannada', nativeName: 'ಕನ್ನಡ', supportsCloning: true },
  { code: 'ml-IN', label: 'Malayalam', nativeName: 'മലയാളം', supportsCloning: true },
  { code: 'mr-IN', label: 'Marathi', nativeName: 'मराठी', supportsCloning: true },
  { code: 'bn-IN', label: 'Bengali', nativeName: 'বাংলা', supportsCloning: true },
  { code: 'gu-IN', label: 'Gujarati', nativeName: 'ગુજરાતી', supportsCloning: true },
  { code: 'pa-IN', label: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', supportsCloning: true },
  { code: 'od-IN', label: 'Odia', nativeName: 'ଓଡ଼ିଆ', supportsCloning: true },
  { code: 'as-IN', label: 'Assamese', nativeName: 'অসমীয়া', supportsCloning: true },
]

export const STT_LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'unknown', label: 'Auto-Detect Language', nativeName: 'Auto', supportsCloning: false },
  ...SUPPORTED_LANGUAGES,
]

export function getLanguageLabel(code: string): string {
  if (!code || code === 'unknown') return 'Auto-Detect'
  const match = SUPPORTED_LANGUAGES.find((l) => l.code === code)
  return match ? `${match.label} (${match.nativeName})` : code
}
