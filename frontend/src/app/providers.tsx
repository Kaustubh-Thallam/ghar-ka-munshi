import { useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/Toast";
import { AudioProvider } from "@/hooks/useAudioPlayer";
import { useAuthStore } from "@/hooks/stores/authStore";
import { usePrefsStore } from "@/hooks/stores/prefsStore";
import { resolveUiLanguage } from "@/lib/i18n";

export function Providers({ children }: { children: ReactNode }) {
  const fontScale = usePrefsStore((s) => s.fontScale);
  const replyLanguage = usePrefsStore((s) => s.replyLanguage);
  const uiLanguage = usePrefsStore((s) => s.uiLanguage);
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  const activeLang = resolveUiLanguage(uiLanguage, replyLanguage);

  useEffect(() => {
    document.documentElement.lang = activeLang;
  }, [activeLang]);

  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  return (
    <AudioProvider>
      <div className={`font-scale-${fontScale} min-h-screen`}>
        {children}
        <Toaster />
      </div>
    </AudioProvider>
  );
}
