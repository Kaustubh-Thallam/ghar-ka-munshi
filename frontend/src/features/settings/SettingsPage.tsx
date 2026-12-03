import { useNavigate } from "react-router-dom";
import {
  Check,
  Copy,
  Eye,
  Globe,
  LogOut,
  MessageCircle,
  Share2,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { useRef, useState } from "react";
import { endpoints } from "@/api/endpoints";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/Toast";
import { useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { usePrefsStore, type FontScale } from "@/hooks/stores/prefsStore";
import { resolveUiLanguage, translate, useT } from "@/lib/i18n";
import { getPublicAppOrigin } from "@/lib/urls";
import { SPOKEN_LANGUAGES } from "@/types/domain";

const ROLE_LABEL_KEYS = {
  owner: "roleOwner",
  admin: "roleAdmin",
  member: "roleMember",
  viewer: "roleViewer",
} as const;

export function SettingsPage() {
  const navigate = useNavigate();
  const { t } = useT();
  const { household, member, updateMember, logout } = useAuthStore();
  const resetLedger = useLedgerStore((s) => s.resetLedger);
  const {
    replyLanguage,
    uiLanguage,
    fontScale,
    autoplayReplies,
    holdToTalk,
    setReplyLanguage,
    setFontScale,
    setAutoplayReplies,
    setHoldToTalk,
  } = usePrefsStore();

  const [copied, setCopied] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const signOutLockRef = useRef(false);
  const langSeqRef = useRef(0);
  const fontSeqRef = useRef(0);
  const inviteCode = household?.inviteCode || "GHAR26";
  const inviteLink = `${getPublicAppOrigin()}/join?code=${inviteCode}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      toast({ message: t("inviteCopiedToast"), variant: "success" });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ message: `${t("householdCodeTitle")}: ${inviteCode}`, variant: "info" });
    }
  };

  const handleShareWhatsApp = () => {
    const text = `Join our "${household?.name || "Family"}" voice ledger on Ghar Ka Munshi! Use code ${inviteCode} or open: ${inviteLink}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const handleLogout = async () => {
    if (signOutLockRef.current) return;
    signOutLockRef.current = true;
    setSigningOut(true);
    try {
      await logout();
      resetLedger();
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

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="font-heading text-3xl font-bold text-deep-brown-900">{t("settingsTitle")}</h1>
        <p className="text-xs text-deep-brown-500 mt-0.5">{t("settingsSubtitle")}</p>
      </div>

      {/* 1. Voice Reply Language */}
      <Card variant="ledger" className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Globe className="w-5 h-5 text-saffron-600" />
          <h2 className="font-heading text-lg font-bold text-deep-brown-900">
            {t("voiceReplyLangTitle")}
          </h2>
        </div>

        <select
          aria-label={t("voiceReplyLangTitle")}
          value={replyLanguage}
          onChange={(e) => {
            const prevLang = replyLanguage;
            const nextLang = e.target.value;
            const seq = ++langSeqRef.current;
            setReplyLanguage(nextLang);
            void endpoints
              .updateMe({ replyLanguage: nextLang })
              .then((updated) => {
                if (seq !== langSeqRef.current) return;
                updateMember(updated);
                const nextUiLang = resolveUiLanguage(
                  nextLang === "auto" ? uiLanguage : nextLang,
                  nextLang,
                );
                toast({ message: translate(nextUiLang, "langUpdatedToast"), variant: "success" });
                void useLedgerStore.getState().regenerateBriefing().catch(() => {});
              })
              .catch((err) => {
                if (seq !== langSeqRef.current) return;
                setReplyLanguage(prevLang);
                toast({
                  message: err instanceof Error ? err.message : "Failed to save preference",
                  variant: "error",
                });
              });
          }}
          className="w-full h-12 rounded-xl border border-deep-brown-200 bg-cream-50 px-3.5 text-sm font-medium text-deep-brown-900 focus:border-saffron-500 focus:bg-white"
        >
          {SPOKEN_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.name} — {lang.nativeLabel}
            </option>
          ))}
        </select>

        <p className="text-xs text-deep-brown-500 leading-relaxed">{t("langHelperText")}</p>
      </Card>

      {/* 2. Share Household Invite */}
      <Card variant="ledger" className="p-4 space-y-3.5">
        <div className="flex items-center gap-2">
          <Share2 className="w-5 h-5 text-saffron-600" />
          <h2 className="font-heading text-lg font-bold text-deep-brown-900">
            {t("shareInviteTitle")}
          </h2>
        </div>

        <div className="rounded-2xl bg-cream-200/70 border border-deep-brown-200/80 py-4 px-3 text-center">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-deep-brown-500">
            {t("householdCodeTitle")}
          </p>
          <p className="font-mono text-3xl font-bold tracking-[0.3em] text-deep-brown-900 mt-1">
            {inviteCode}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant="secondary"
            size="md"
            icon={copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            onClick={() => void handleCopyInvite()}
          >
            {copied ? t("copied") : t("copyLink")}
          </Button>
          <Button
            variant="forest"
            size="md"
            icon={<MessageCircle className="w-4 h-4" />}
            onClick={handleShareWhatsApp}
          >
            WhatsApp
          </Button>
        </div>
      </Card>

      {/* 3. Accessibility */}
      <Card variant="ledger" className="p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Eye className="w-5 h-5 text-saffron-600" />
          <h2 className="font-heading text-lg font-bold text-deep-brown-900">
            {t("readingComfortTitle")}
          </h2>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-deep-brown-800">{t("textSizeLabel")}</p>
          <div className="grid grid-cols-3 gap-2">
            {([100, 125, 150] as FontScale[]).map((scale) => (
              <button
                key={scale}
                type="button"
                onClick={() => {
                  const seq = ++fontSeqRef.current;
                  setFontScale(scale);
                  void endpoints
                    .updateMe({ fontScale: scale })
                    .then((updated) => {
                      if (seq === fontSeqRef.current) {
                        updateMember(updated);
                      }
                    })
                    .catch(() => {
                      // Local display comfort stays applied even if offline or server unreachable
                    });
                }}
                className={`h-11 rounded-xl border text-sm font-semibold transition-all ${
                  fontScale === scale
                    ? "bg-deep-brown-900 text-cream-50 border-deep-brown-900 shadow-card-sm"
                    : "bg-cream-50 text-deep-brown-800 border-deep-brown-200 hover:bg-cream-200"
                }`}
              >
                {scale}%
              </button>
            ))}
          </div>
        </div>

        <div className="ledger-rule" />

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-deep-brown-900">{t("autoplayTitle")}</p>
            <p className="text-xs text-deep-brown-500">{t("autoplayDesc")}</p>
          </div>
          <Switch
            checked={autoplayReplies}
            onCheckedChange={setAutoplayReplies}
            aria-label={t("autoplayTitle")}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-deep-brown-900">{t("holdToTalkTitle")}</p>
            <p className="text-xs text-deep-brown-500">{t("holdToTalkDesc")}</p>
          </div>
          <Switch
            checked={holdToTalk}
            onCheckedChange={setHoldToTalk}
            aria-label={t("holdToTalkTitle")}
          />
        </div>
      </Card>

      {/* 4. Family Member Account */}
      <Card variant="ledger" className="p-4 space-y-3.5">
        <div className="flex items-center gap-2">
          <User className="w-5 h-5 text-saffron-600" />
          <h2 className="font-heading text-lg font-bold text-deep-brown-900">
            {t("accountTitle")}
          </h2>
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-cream-200/60 p-3.5 border border-deep-brown-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-gradient-saffron text-white font-bold text-lg flex items-center justify-center">
              {(member?.name?.[0] || "A").toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-deep-brown-900">{member?.name || "Amma"}</p>
              <p className="text-xs text-deep-brown-500">{household?.name || "Sharma Family"}</p>
            </div>
          </div>
          <Badge variant="default" className="uppercase">
            {t(ROLE_LABEL_KEYS[member?.role || "owner"])}
          </Badge>
        </div>

        <div className="space-y-2">
          <Button
            variant="secondary"
            size="lg"
            className="w-full"
            disabled={signingOut}
            icon={<Users className="w-4 h-4" />}
            onClick={() => navigate("/welcome?tab=signin")}
          >
            {t("switchMember")}
          </Button>
          <Button
            variant="destructive"
            size="lg"
            className="w-full"
            loading={signingOut}
            icon={<LogOut className="w-4 h-4" />}
            onClick={() => void handleLogout()}
          >
            {signingOut ? t("signingOut") : t("signOut")}
          </Button>
        </div>
      </Card>

      {/* 5. About & Wispr Flow Credit */}
      <Card variant="ledger" className="p-4 text-center space-y-2">
        <Badge variant="default" className="mx-auto">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{t("builtWithWispr")}</span>
        </Badge>
        <p className="font-heading text-base font-bold text-deep-brown-900">{t("versionTag")}</p>
        <p className="text-xs text-deep-brown-500">{t("hackathonCredit")}</p>
      </Card>
    </div>
  );
}

