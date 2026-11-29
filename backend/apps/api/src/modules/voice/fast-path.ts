export type FastPathIntent = 'confirm' | 'reject';

const CONFIRM_PHRASES: ReadonlySet<string> = new Set([
  'yes',
  'ok',
  'okay',
  'yep',
  'yeah',
  'save',
  'confirm',
  'save it',
  'haan',
  'ha',
  'han',
  'hanji',
  'haanji',
  'theek hai',
  'thik hai',
  'save karo',
  'save kar do',
  'kar do',
  'aamaa',
  'aama',
  'seri',
  'sari',
  'avunu',
  'howdu',
  'haudu',
  'athe',
  'ho',
  'hoy',
  'hoye',
  'हां',
  'हाँ',
  'जी हां',
  'ठीक है',
  'सेव करो',
  'सेव कर दो',
  'ஆமா',
  'ஆமாம்',
  'சரி',
  'అవును',
  'ಹೌದು',
  'അതെ',
]);

const REJECT_PHRASES: ReadonlySet<string> = new Set([
  'no',
  'nope',
  'cancel',
  'discard',
  'nahi',
  'na',
  'mat karo',
  'cancel karo',
  'vendaam',
  'vendam',
  'illa',
  'illai',
  'vaddu',
  'oddu',
  'beda',
  'nako',
  'नहीं',
  'नही',
  'रद्द करो',
  'मत करो',
  'வேண்டாம்',
  'இல்லை',
  'వద్దు',
]);

export function normalizeFastPathPhrase(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[!.,?।]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Matches pure multilingual confirm/reject utterances.
 * Reject + extra words (e.g. "no, 5000") returns null so it routes to LLM correction.
 */
export function detectFastPathIntent(transcript: string): FastPathIntent | null {
  const normalized = normalizeFastPathPhrase(transcript);
  if (!normalized) {
    return null;
  }
  if (CONFIRM_PHRASES.has(normalized)) {
    return 'confirm';
  }
  if (REJECT_PHRASES.has(normalized)) {
    return 'reject';
  }
  // Allow short compound confirmations like "haan, save kar do" or "yes, save"
  const strippedCommas = normalized.replace(/[,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (CONFIRM_PHRASES.has(strippedCommas)) {
    return 'confirm';
  }
  if (/^(yes|haan|ha|aamaa|seri|avunu|howdu|ho)\s+(save|save karo|save kar do|kar do|confirm)$/.test(strippedCommas)) {
    return 'confirm';
  }
  return null;
}
