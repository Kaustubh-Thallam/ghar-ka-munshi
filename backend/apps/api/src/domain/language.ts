import {
  fromSarvamLangCode,
  isBulbulSupported,
  isValidBcp47,
  toSarvamLangCode,
} from '@gkm/shared';

export { fromSarvamLangCode, isBulbulSupported, toSarvamLangCode };

export function isPredominantlyLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) {
    return false;
  }
  let latinCount = 0;
  for (const ch of letters) {
    if (/\p{Script=Latin}/u.test(ch)) {
      latinCount += 1;
    }
  }
  return latinCount / letters.length >= 0.7;
}

export function detectIndicScriptLanguage(text: string | null | undefined): string | null {
  if (!text) return null;
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN';
  if (/[\u0B00-\u0B7F]/.test(text)) return 'or-IN';
  if (/[\u0900-\u097F]/.test(text)) {
    if (/(आहे|आहेत|नाही|माझ्या|तुमच्या|कुटुंब|खातेवही|उद्या|आजचा)/.test(text)) {
      return 'mr-IN';
    }
    return 'hi-IN';
  }
  return null;
}

export function resolveReplyLanguage(input: {
  memberReplyLanguage: string;
  sttLanguageCode?: string | null;
  llmDetectedLanguage?: string | null;
  transcript?: string;
}): string {
  const memberPref = input.memberReplyLanguage.trim();
  if (memberPref !== 'auto' && isValidBcp47(memberPref)) {
    return fromSarvamLangCode(memberPref);
  }

  const rawStt = input.sttLanguageCode?.trim() ?? '';
  const stt = rawStt ? fromSarvamLangCode(rawStt) : null;

  const rawLlm = input.llmDetectedLanguage?.trim() ?? '';
  const normalizedLlm = rawLlm ? fromSarvamLangCode(rawLlm) : null;
  const llm = normalizedLlm && isValidBcp47(normalizedLlm) ? normalizedLlm : null;

  const sttUnusable = !stt || stt.toLowerCase() === 'unknown' || !isValidBcp47(stt);
  const romanizedIndic = Boolean(
    input.transcript && isPredominantlyLatin(input.transcript) && llm && llm !== 'en-IN',
  );

  if (sttUnusable || romanizedIndic) {
    return llm ?? detectIndicScriptLanguage(input.transcript) ?? 'en-IN';
  }

  return stt;
}
