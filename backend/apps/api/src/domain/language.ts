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
    return llm ?? 'en-IN';
  }

  return stt;
}
