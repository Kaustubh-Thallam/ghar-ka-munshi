import { usePrefsStore } from "@/hooks/stores/prefsStore";
import { BN_IN, GU_IN, HI_IN, MR_IN, OR_IN, PA_IN } from "./locales-north";
import { KN_IN, ML_IN, TA_IN, TE_IN } from "./locales-south";
import { EN_MESSAGES, type TranslationBundle, type TranslationKey } from "./types";

const BUNDLES: Record<string, TranslationBundle> = {
  "en-IN": EN_MESSAGES,
  "hi-IN": HI_IN,
  "mr-IN": MR_IN,
  "gu-IN": GU_IN,
  "pa-IN": PA_IN,
  "bn-IN": BN_IN,
  "or-IN": OR_IN,
  "te-IN": TE_IN,
  "ta-IN": TA_IN,
  "kn-IN": KN_IN,
  "ml-IN": ML_IN,
};

export type Translator = (
  key: TranslationKey,
  vars?: Record<string, string | number>,
) => string;

export function isSupportedUiLanguage(lang: string | null | undefined): lang is string {
  return Boolean(lang && lang in BUNDLES);
}

export function syncAutoUiLanguage(detectedLang: string | null | undefined): boolean {
  if (!isSupportedUiLanguage(detectedLang)) return false;
  const { replyLanguage, uiLanguage, setUiLanguage } = usePrefsStore.getState();
  if (replyLanguage !== "auto" || uiLanguage === detectedLang) {
    return false;
  }
  setUiLanguage(detectedLang);
  return true;
}

export function resolveUiLanguage(uiLanguage: string, replyLanguage: string): string {
  if (uiLanguage && uiLanguage in BUNDLES) {
    return uiLanguage;
  }
  if (replyLanguage && replyLanguage !== "auto" && replyLanguage in BUNDLES) {
    return replyLanguage;
  }
  return "en-IN";
}

export function translate(
  lang: string,
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  const bundle = BUNDLES[lang] ?? EN_MESSAGES;
  let text = bundle[key] ?? EN_MESSAGES[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{{${k}}}`, String(v));
    }
  }
  return text;
}

export function useT() {
  const replyLanguage = usePrefsStore((s) => s.replyLanguage);
  const uiLanguage = usePrefsStore((s) => s.uiLanguage);
  const lang = resolveUiLanguage(uiLanguage, replyLanguage);
  const t: Translator = (key, vars) => translate(lang, key, vars);
  return { t, lang };
}

export type { TranslationKey, TranslationBundle };
