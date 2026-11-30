import { lazy, Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { toast } from "@/components/ui/Toast";
import { BookOpen, Home, MessageCircle, Settings, Users } from "lucide-react";
import { useAuthStore } from "@/hooks/stores/authStore";
import { useVoiceStore } from "@/hooks/stores/voiceStore";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useVoiceTurn } from "@/hooks/useVoiceTurn";
import { MicButton } from "@/features/voice/MicButton";

const loadVoiceOverlay = () => import("@/features/voice/VoiceOverlay");
const loadTypeInstead = () => import("@/features/voice/TypeInsteadSheet");

const VoiceOverlay = lazy(() =>
  loadVoiceOverlay().then((m) => ({ default: m.VoiceOverlay })),
);
const TypeInsteadSheet = lazy(() =>
  loadTypeInstead().then((m) => ({ default: m.TypeInsteadSheet })),
);

export function AppShell() {
  const navigate = useNavigate();
  const { household, member } = useAuthStore();
  const isVoiceOpen = useVoiceStore((s) => s.isOpen);
  const openOverlay = useVoiceStore((s) => s.openOverlay);
  const { stop, unlockAudio } = useAudioPlayer();
  const { submitTypedText } = useVoiceTurn();
  const [typeInsteadOpen, setTypeInsteadOpen] = useState(false);

  useEffect(() => {
    const warm = () => {
      void loadVoiceOverlay();
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm);
      return () => window.cancelIdleCallback(id);
    }
    const timer = globalThis.setTimeout(warm, 800);
    return () => globalThis.clearTimeout(timer);
  }, []);

  const handleOpenMic = () => {
    if (member?.role === "viewer") {
      toast({ message: "Viewer accounts have read-only access. Ask questions in the Ask tab.", variant: "info" });
      return;
    }
    stop();
    unlockAudio();
    openOverlay("auto", "recording");
  };

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `touch-target flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl transition-colors ${
      isActive ? "text-saffron-600 font-semibold" : "text-deep-brown-500 hover:text-deep-brown-800"
    }`;

  return (
    <div className="min-h-screen flex flex-col max-w-content mx-auto relative">
      {/* Classic Top Ledger Header */}
      <header className="sticky top-0 z-30 glass border-b border-deep-brown-200/50 safe-top">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-deep-brown-900 text-amber-400 flex items-center justify-center font-heading font-bold text-lg shadow-card-sm border border-amber-400/40 shrink-0">
              मु
            </div>
            <div className="min-w-0">
              <p className="font-heading text-base font-bold text-deep-brown-900 leading-tight truncate">
                {household?.name || "Sharma Family"}
              </p>
              <p className="text-[11px] text-deep-brown-500 leading-tight">
                Ghar Ka Munshi • Ledger
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/welcome?tab=signin")}
            className="inline-flex items-center gap-1.5 rounded-full bg-cream-200/90 hover:bg-amber-100 border border-deep-brown-200/80 px-3 py-1.5 text-xs font-semibold text-deep-brown-900 transition-colors shrink-0"
          >
            <span className="w-5 h-5 rounded-full bg-gradient-saffron text-white text-[10px] font-bold inline-flex items-center justify-center">
              {(member?.name?.[0] || "A").toUpperCase()}
            </span>
            <span>{member?.name || "Amma"}</span>
            <Users className="w-3.5 h-3.5 text-deep-brown-500 ml-0.5" />
          </button>
        </div>
      </header>

      {/* Page Body */}
      <main className="flex-1 px-4 pt-4 pb-28">
        <Outlet />
      </main>

      {/* Classic Bottom Navigation Bar with Raised Centre Mic */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-content z-30 safe-bottom"
      >
        <div className="mx-3 mb-2 rounded-2xl glass shadow-glass border border-deep-brown-200/60 px-2 py-1.5 grid grid-cols-5 items-center">
          <NavLink to="/" end className={navItemClass}>
            {({ isActive }) => (
              <>
                <Home className="w-5 h-5" />
                <span className="text-[11px]">Home</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-saffron-500" />}
              </>
            )}
          </NavLink>

          <NavLink to="/ask" className={navItemClass}>
            {({ isActive }) => (
              <>
                <MessageCircle className="w-5 h-5" />
                <span className="text-[11px]">Ask</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-saffron-500" />}
              </>
            )}
          </NavLink>

          <div className="flex justify-center -mt-7">
            <MicButton size="nav" onClick={handleOpenMic} ariaLabel="Speak to add or ask" />
          </div>

          <NavLink to="/entries" className={navItemClass}>
            {({ isActive }) => (
              <>
                <BookOpen className="w-5 h-5" />
                <span className="text-[11px]">Records</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-saffron-500" />}
              </>
            )}
          </NavLink>

          <NavLink to="/settings" className={navItemClass}>
            {({ isActive }) => (
              <>
                <Settings className="w-5 h-5" />
                <span className="text-[11px]">Settings</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-saffron-500" />}
              </>
            )}
          </NavLink>
        </div>
      </nav>

      <Suspense fallback={null}>
        {isVoiceOpen && <VoiceOverlay onRequestTypeInstead={() => setTypeInsteadOpen(true)} />}
        {typeInsteadOpen && (
          <TypeInsteadSheet
            isOpen={typeInsteadOpen}
            onClose={() => setTypeInsteadOpen(false)}
            onSubmit={(text) => {
              openOverlay("capture", "processing");
              void submitTypedText(text);
            }}
          />
        )}
      </Suspense>
    </div>
  );
}

