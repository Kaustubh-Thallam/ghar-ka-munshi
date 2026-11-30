import { useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/Toast";
import { AudioProvider } from "@/hooks/useAudioPlayer";
import { useAuthStore } from "@/hooks/stores/authStore";
import { usePrefsStore } from "@/hooks/stores/prefsStore";

export function Providers({ children }: { children: ReactNode }) {
  const fontScale = usePrefsStore((s) => s.fontScale);
  const hydrateSession = useAuthStore((s) => s.hydrateSession);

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
