import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { toast } from "@/components/ui/Toast";
import {
  Bell,
  BookOpen,
  ChevronDown,
  Home,
  Loader2,
  LogOut,
  MessageCircle,
  Pencil,
  Settings,
  Users,
} from "lucide-react";
import { AlertsSheet } from "@/components/common/AlertsSheet";
import { ProfileSheet } from "@/components/common/ProfileSheet";
import { useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { useVoiceStore } from "@/hooks/stores/voiceStore";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useVoiceTurn } from "@/hooks/useVoiceTurn";
import { useT } from "@/lib/i18n";
import { MicButton } from "@/features/voice/MicButton";

const loadVoiceOverlay = () => import("@/features/voice/VoiceOverlay");
const loadTypeInstead = () => import("@/features/voice/TypeInsteadSheet");

const VoiceOverlay = lazy(() =>
  loadVoiceOverlay().then((m) => ({ default: m.VoiceOverlay })),
);
const TypeInsteadSheet = lazy(() =>
  loadTypeInstead().then((m) => ({ default: m.TypeInsteadSheet })),
);

const ROLE_LABEL_KEYS = {
  owner: "roleOwner",
  admin: "roleAdmin",
  member: "roleMember",
  viewer: "roleViewer",
} as const;

export function AppShell() {
  const navigate = useNavigate();
  const { t } = useT();
  const { household, member, logout } = useAuthStore();
  const alerts = useLedgerStore((s) => s.alerts);
  const isAlertsOpen = useLedgerStore((s) => s.isAlertsOpen);
  const openAlerts = useLedgerStore((s) => s.openAlerts);
  const closeAlerts = useLedgerStore((s) => s.closeAlerts);
  const hasLoaded = useLedgerStore((s) => s.hasLoaded);
  const isLoading = useLedgerStore((s) => s.isLoading);
  const refreshLedger = useLedgerStore((s) => s.refreshLedger);
  const resetLedger = useLedgerStore((s) => s.resetLedger);
  const isVoiceOpen = useVoiceStore((s) => s.isOpen);
  const openOverlay = useVoiceStore((s) => s.openOverlay);
  const { stop, unlockAudio } = useAudioPlayer();
  const { submitTypedText } = useVoiceTurn();

  const [typeInsteadOpen, setTypeInsteadOpen] = useState(false);
  const [typeInsteadInitial, setTypeInsteadInitial] = useState("");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const signOutLockRef = useRef(false);
  const hasHighAlert = alerts.some((alert) => alert.severity === "high");

  useEffect(() => {
    if (!hasLoaded && !isLoading) {
      void refreshLedger();
    }
  }, [hasLoaded, isLoading, refreshLedger]);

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

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [accountMenuOpen]);

  const handleSignOut = async () => {
    if (signOutLockRef.current) return;
    signOutLockRef.current = true;
    setSigningOut(true);
    try {
      await logout();
      resetLedger();
      setAccountMenuOpen(false);
      navigate("/welcome?tab=signin");
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Could not sign out",
        variant: "error",
      });
    } finally {
      signOutLockRef.current = false;
      setSigningOut(false);
    }
  };

  const handleOpenMic = () => {
    if (member?.role === "viewer") {
      toast({ message: t("viewerRecordHint"), variant: "info" });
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
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-label={t("navHome")}
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity"
          >
            <div className="w-9 h-9 rounded-xl bg-deep-brown-900 text-amber-400 flex items-center justify-center font-heading font-bold text-lg shadow-card-sm border border-amber-400/40 shrink-0">
              मु
            </div>
            <div className="min-w-0">
              <p className="font-heading text-base font-bold text-deep-brown-900 leading-tight truncate">
                {household?.name || "Sharma Family"}
              </p>
              <p className="text-[11px] text-deep-brown-500 leading-tight truncate">
                {t("headerSubtitle")}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openAlerts}
              aria-label={t("alertsButtonAria")}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-cream-200/90 hover:bg-amber-100 border border-deep-brown-200/80 text-deep-brown-800 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {alerts.length > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center shadow-sm ${
                    hasHighAlert ? "bg-terracotta-500" : "bg-saffron-600"
                  }`}
                >
                  {alerts.length > 9 ? "9+" : alerts.length}
                </span>
              )}
            </button>

            <div ref={menuContainerRef} className="relative shrink-0">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-full bg-cream-200/90 hover:bg-amber-100 border border-deep-brown-200/80 px-3 py-1.5 text-xs font-semibold text-deep-brown-900 transition-colors"
              >
                <span className="w-5 h-5 rounded-full bg-gradient-saffron text-white text-[10px] font-bold inline-flex items-center justify-center">
                  {(member?.name?.[0] || "A").toUpperCase()}
                </span>
                <span className="max-w-[96px] truncate">{member?.name || "Amma"}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-deep-brown-500 transition-transform ${
                    accountMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

            {accountMenuOpen && (
              <div
                role="menu"
                aria-label={t("accountTitle")}
                className="absolute right-0 mt-2 w-64 rounded-2xl bg-cream-50 border border-deep-brown-200 shadow-glass-lg py-2 z-50 animate-fade-in-scale origin-top-right"
              >
                <div className="px-4 py-2.5 border-b border-deep-brown-100">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-heading text-sm font-bold text-deep-brown-900 truncate">
                      {member?.name || "Amma"}
                    </p>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-saffron-100 text-saffron-800">
                      {t(ROLE_LABEL_KEYS[member?.role || "owner"])}
                    </span>
                  </div>
                  <p className="text-xs text-deep-brown-500 truncate mt-0.5">
                    {household?.name || "Sharma Family"}
                    {household?.inviteCode ? ` • ${household.inviteCode}` : ""}
                  </p>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setProfileOpen(true);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-medium text-deep-brown-800 hover:bg-cream-200/80 flex items-center gap-2.5 transition-colors"
                  >
                    <Pencil className="w-4 h-4 text-saffron-600 shrink-0" />
                    <span>{t("editProfile")}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate("/settings");
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-medium text-deep-brown-800 hover:bg-cream-200/80 flex items-center gap-2.5 transition-colors"
                  >
                    <Settings className="w-4 h-4 text-deep-brown-500 shrink-0" />
                    <span>{t("accountMenuSettings")}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate("/welcome?tab=signin");
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-medium text-deep-brown-800 hover:bg-cream-200/80 flex items-center gap-2.5 transition-colors"
                  >
                    <Users className="w-4 h-4 text-deep-brown-500 shrink-0" />
                    <span>{t("switchMember")}</span>
                  </button>
                </div>

                <div className="border-t border-deep-brown-100 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    className="w-full px-4 py-2.5 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 flex items-center gap-2.5 transition-colors"
                  >
                    {signingOut ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <LogOut className="w-4 h-4 shrink-0" />
                    )}
                    <span>{signingOut ? t("signingOut") : t("signOut")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      </header>

      {/* Page Body */}
      <main className="flex-1 px-4 pt-3 pb-36">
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
                <span className="text-[11px]">{t("navHome")}</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-saffron-500" />}
              </>
            )}
          </NavLink>

          <NavLink to="/ask" className={navItemClass}>
            {({ isActive }) => (
              <>
                <MessageCircle className="w-5 h-5" />
                <span className="text-[11px]">{t("navAsk")}</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-saffron-500" />}
              </>
            )}
          </NavLink>

          <div className="flex justify-center -mt-7">
            <MicButton size="nav" onClick={handleOpenMic} ariaLabel={t("speakToMunshi")} />
          </div>

          <NavLink to="/entries" className={navItemClass}>
            {({ isActive }) => (
              <>
                <BookOpen className="w-5 h-5" />
                <span className="text-[11px]">{t("navRecords")}</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-saffron-500" />}
              </>
            )}
          </NavLink>

          <NavLink to="/settings" className={navItemClass}>
            {({ isActive }) => (
              <>
                <Settings className="w-5 h-5" />
                <span className="text-[11px]">{t("navSettings")}</span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-saffron-500" />}
              </>
            )}
          </NavLink>
        </div>
      </nav>

      <AlertsSheet isOpen={isAlertsOpen} onClose={closeAlerts} />
      <ProfileSheet isOpen={profileOpen} onClose={() => setProfileOpen(false)} />

      <Suspense fallback={null}>
        {isVoiceOpen && (
          <VoiceOverlay
            onRequestTypeInstead={(prefill) => {
              setTypeInsteadInitial(prefill ?? "");
              setTypeInsteadOpen(true);
            }}
          />
        )}
        {typeInsteadOpen && (
          <TypeInsteadSheet
            isOpen={typeInsteadOpen}
            initialText={typeInsteadInitial}
            onClose={() => {
              setTypeInsteadOpen(false);
              setTypeInsteadInitial("");
            }}
            onSubmit={(text) => {
              setTypeInsteadInitial("");
              openOverlay("capture", "processing");
              void submitTypedText(text);
            }}
          />
        )}
      </Suspense>
    </div>
  );
}

