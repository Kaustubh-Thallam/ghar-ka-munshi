import { useEffect, useRef, useState } from "react";
import { User } from "lucide-react";
import { endpoints } from "@/api/endpoints";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { usePrefsStore, type FontScale } from "@/hooks/stores/prefsStore";
import { resolveUiLanguage, translate, useT } from "@/lib/i18n";
import { SPOKEN_LANGUAGES } from "@/types/domain";

interface ProfileSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ProfileSheet({ isOpen, onClose }: ProfileSheetProps) {
  const { t, lang: activeLang } = useT();
  const { member, updateMember } = useAuthStore();
  const { replyLanguage, uiLanguage, fontScale, setReplyLanguage, setUiLanguage, setFontScale } =
    usePrefsStore();

  const [displayName, setDisplayName] = useState(member?.name ?? "");
  const [selectedLang, setSelectedLang] = useState(replyLanguage);
  const [selectedScale, setSelectedScale] = useState<FontScale>(fontScale);
  const [saving, setSaving] = useState(false);
  const saveLockRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(member?.name ?? "");
    setSelectedLang(member?.replyLanguage || replyLanguage || "auto");
    setSelectedScale(fontScale);
  }, [isOpen, member, replyLanguage, fontScale]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed || saveLockRef.current) return;

    saveLockRef.current = true;
    setSaving(true);
    const prevLang = replyLanguage;
    const prevScale = fontScale;

    setReplyLanguage(selectedLang);
    if (selectedLang !== "auto") {
      setUiLanguage(selectedLang);
    }
    setFontScale(selectedScale);

    try {
      const updated = await endpoints.updateMe({
        displayName: trimmed,
        replyLanguage: selectedLang,
        fontScale: selectedScale,
      });
      updateMember(updated);
      const nextUiLang = resolveUiLanguage(
        selectedLang,
        selectedLang === "auto" ? uiLanguage : selectedLang,
      );
      toast({ message: translate(nextUiLang || activeLang, "profileUpdated"), variant: "success" });
      if (selectedLang !== prevLang) {
        void useLedgerStore.getState().regenerateBriefing().catch(() => {});
      }
      onClose();
    } catch (err) {
      setReplyLanguage(prevLang);
      setFontScale(prevScale);
      toast({
        message: err instanceof Error ? err.message : "Could not update profile",
        variant: "error",
      });
    } finally {
      saveLockRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={t("profileTitle")}
      subtitle={t("profileSubtitle")}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <Input
          label={t("displayNameLabel")}
          icon={<User className="w-4 h-4" />}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={30}
          required
        />

        <div className="space-y-1.5">
          <label htmlFor="profile-lang" className="block text-sm font-medium text-deep-brown-800">
            {t("preferredLanguage")}
          </label>
          <select
            id="profile-lang"
            value={selectedLang}
            onChange={(e) => setSelectedLang(e.target.value)}
            className="w-full h-12 rounded-xl border border-deep-brown-200 bg-cream-50 px-3.5 text-sm font-medium text-deep-brown-900 focus:border-saffron-500 focus:bg-white"
          >
            {SPOKEN_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name} ({lang.nativeLabel})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-deep-brown-800">{t("textSizeLabel")}</p>
          <div className="grid grid-cols-3 gap-2">
            {([100, 125, 150] as FontScale[]).map((scale) => (
              <button
                key={scale}
                type="button"
                onClick={() => setSelectedScale(scale)}
                className={`h-11 rounded-xl border text-sm font-semibold transition-all ${
                  selectedScale === scale
                    ? "bg-deep-brown-900 text-cream-50 border-deep-brown-900 shadow-card-sm"
                    : "bg-cream-50 text-deep-brown-800 border-deep-brown-200 hover:bg-cream-200"
                }`}
              >
                {scale}%
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 pt-2">
          <Button
            type="button"
            variant="secondary"
            className="flex-1"
            disabled={saving}
            onClick={onClose}
          >
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" className="flex-1" loading={saving}>
            {saving ? t("saving") : t("saveProfile")}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
