import { create } from "zustand";
import { persist } from "zustand/middleware";

export type FontScale = 100 | 125 | 150;

interface PrefsState {
  replyLanguage: string;
  uiLanguage: string;
  fontScale: FontScale;
  autoplayReplies: boolean;
  holdToTalk: boolean;
  setReplyLanguage: (lang: string) => void;
  setUiLanguage: (lang: string) => void;
  setFontScale: (scale: FontScale) => void;
  setAutoplayReplies: (enabled: boolean) => void;
  setHoldToTalk: (enabled: boolean) => void;
}

export const usePrefsStore = create<PrefsState>()(
  persist(
    (set) => ({
      replyLanguage: "auto",
      uiLanguage: "en-IN",
      fontScale: 100,
      autoplayReplies: true,
      holdToTalk: false,
      setReplyLanguage: (replyLanguage) =>
        set((state) => ({
          replyLanguage,
          uiLanguage: replyLanguage !== "auto" ? replyLanguage : state.uiLanguage,
        })),
      setUiLanguage: (uiLanguage) => set({ uiLanguage }),
      setFontScale: (fontScale) => set({ fontScale }),
      setAutoplayReplies: (autoplayReplies) => set({ autoplayReplies }),
      setHoldToTalk: (holdToTalk) => set({ holdToTalk }),
    }),
    {
      name: "gkm-user-prefs",
    },
  ),
);

