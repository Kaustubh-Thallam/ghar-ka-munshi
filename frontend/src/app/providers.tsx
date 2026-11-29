import { useEffect, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "@/i18n";
import { Toaster } from "@/components/ui/Toast";
import { AudioProvider } from "@/hooks/useAudioPlayer";
import { useAuthStore } from "@/hooks/stores/authStore";
import { usePrefsStore } from "@/hooks/stores/prefsStore";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

export function Providers({ children }: { children: ReactNode }) {
  const fontScale = usePrefsStore((s) => s.fontScale);
  const hydrateSession = useAuthStore((s) => s.hydrateSession);

  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <AudioProvider>
          <div className={`font-scale-${fontScale} min-h-screen`}>
            {children}
            <Toaster />
          </div>
        </AudioProvider>
      </I18nextProvider>
    </QueryClientProvider>
  );
}
