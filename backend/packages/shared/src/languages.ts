export interface LanguageMeta {
  readonly code: string;
  readonly sarvamCode: string;
  readonly name: string;
  readonly nativeName: string;
  readonly bulbulSupported: boolean;
}

/**
 * 22 scheduled Indian languages + Indian English (en-IN) = 23 total.
 * 11 languages are supported by Sarvam bulbul:v3 TTS in [MVP — Nov 30];
 * the remaining 12 return `tts: null` (text-only reply).
 */
export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  // 11 bulbul:v3 supported languages
  { code: 'en-IN', sarvamCode: 'en-IN', name: 'English (India)', nativeName: 'English', bulbulSupported: true },
  { code: 'hi-IN', sarvamCode: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', bulbulSupported: true },
  { code: 'bn-IN', sarvamCode: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা', bulbulSupported: true },
  { code: 'ta-IN', sarvamCode: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', bulbulSupported: true },
  { code: 'te-IN', sarvamCode: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', bulbulSupported: true },
  { code: 'kn-IN', sarvamCode: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ', bulbulSupported: true },
  { code: 'ml-IN', sarvamCode: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം', bulbulSupported: true },
  { code: 'mr-IN', sarvamCode: 'mr-IN', name: 'Marathi', nativeName: 'मराठी', bulbulSupported: true },
  { code: 'gu-IN', sarvamCode: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી', bulbulSupported: true },
  { code: 'pa-IN', sarvamCode: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', bulbulSupported: true },
  { code: 'or-IN', sarvamCode: 'od-IN', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', bulbulSupported: true },

  // 12 text-only scheduled Indian languages in [MVP — Nov 30]
  { code: 'as-IN', sarvamCode: 'as-IN', name: 'Assamese', nativeName: 'অসমীয়া', bulbulSupported: false },
  { code: 'brx-IN', sarvamCode: 'brx-IN', name: 'Bodo', nativeName: "बर'", bulbulSupported: false },
  { code: 'doi-IN', sarvamCode: 'doi-IN', name: 'Dogri', nativeName: 'डोगरी', bulbulSupported: false },
  { code: 'ks-IN', sarvamCode: 'ks-IN', name: 'Kashmiri', nativeName: 'कॉशुर / کٲشُر', bulbulSupported: false },
  { code: 'kok-IN', sarvamCode: 'kok-IN', name: 'Konkani', nativeName: 'कोंकणी', bulbulSupported: false },
  { code: 'mai-IN', sarvamCode: 'mai-IN', name: 'Maithili', nativeName: 'मैथिली', bulbulSupported: false },
  { code: 'mni-IN', sarvamCode: 'mni-IN', name: 'Manipuri', nativeName: 'মৈতৈলোন্', bulbulSupported: false },
  { code: 'ne-IN', sarvamCode: 'ne-IN', name: 'Nepali', nativeName: 'नेपाली', bulbulSupported: false },
  { code: 'sa-IN', sarvamCode: 'sa-IN', name: 'Sanskrit', nativeName: 'संस्कृतम्', bulbulSupported: false },
  { code: 'sat-IN', sarvamCode: 'sat-IN', name: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', bulbulSupported: false },
  { code: 'sd-IN', sarvamCode: 'sd-IN', name: 'Sindhi', nativeName: 'सिन्धी / سنڌي', bulbulSupported: false },
  { code: 'ur-IN', sarvamCode: 'ur-IN', name: 'Urdu', nativeName: 'اردو', bulbulSupported: false },
] as const;

export const BULBUL_SUPPORTED_LANGUAGES: readonly LanguageMeta[] = SUPPORTED_LANGUAGES.filter(
  (lang) => lang.bulbulSupported,
);

export const BULBUL_SUPPORTED_CODES: ReadonlySet<string> = new Set(
  BULBUL_SUPPORTED_LANGUAGES.map((lang) => lang.code),
);

const LANGUAGE_BY_CODE: ReadonlyMap<string, LanguageMeta> = new Map(
  SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang]),
);

export const BCP47_TAG_REGEX = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-([A-Z]{2}|\d{3}))?$/;

export function toSarvamLangCode(code: string): string {
  const trimmed = code.trim();
  return trimmed === 'or-IN' ? 'od-IN' : trimmed;
}

export function fromSarvamLangCode(code: string): string {
  const trimmed = code.trim();
  return trimmed === 'od-IN' ? 'or-IN' : trimmed;
}

export function isBulbulSupported(code: string): boolean {
  return BULBUL_SUPPORTED_CODES.has(fromSarvamLangCode(code));
}

export function isValidBcp47(value: string): boolean {
  return BCP47_TAG_REGEX.test(value.trim());
}

export function isValidReplyLanguage(value: string): boolean {
  const trimmed = value.trim();
  return trimmed === 'auto' || isValidBcp47(trimmed);
}

export function getLanguageMeta(code: string): LanguageMeta | undefined {
  return LANGUAGE_BY_CODE.get(fromSarvamLangCode(code));
}
