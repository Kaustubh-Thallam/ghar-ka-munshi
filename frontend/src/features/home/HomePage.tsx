import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Bell, ChevronRight, Keyboard } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AlertRow, useAlertSettle } from "@/components/common/AlertsSheet";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { Card } from "@/components/ui/Card";
import { toast } from "@/components/ui/Toast";
import { useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { useVoiceStore } from "@/hooks/stores/voiceStore";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useVoiceTurn } from "@/hooks/useVoiceTurn";
import { useT } from "@/lib/i18n";
import { MicButton } from "@/features/voice/MicButton";
import { TypeInsteadSheet } from "@/features/voice/TypeInsteadSheet";
import { BriefingCard } from "./BriefingCard";
import { TodayStrip } from "./TodayStrip";

export function HomePage() {
  const navigate = useNavigate();
  const { t, lang } = useT();
  const { member } = useAuthStore();
  const { alerts, briefing, isLoading, hasLoaded, openAlerts, refreshLedger, regenerateBriefing } =
    useLedgerStore();
  const openOverlay = useVoiceStore((s) => s.openOverlay);
  const { stop, unlockAudio } = useAudioPlayer();
  const { submitTypedText } = useVoiceTurn();

  const [typeInsteadOpen, setTypeInsteadOpen] = useState(false);
  const [generatingBriefing, setGeneratingBriefing] = useState(false);
  const { settlingEntryId, settleAlert } = useAlertSettle();
  const canWrite = member?.role !== "viewer";

  useEffect(() => {
    if (!hasLoaded) {
      void refreshLedger();
    }
  }, [hasLoaded, refreshLedger]);

  const previewAlerts = alerts.slice(0, 3);
  const todayLabel = (() => {
    try {
      return new Intl.DateTimeFormat(lang, {
        weekday: "long",
        day: "numeric",
        month: "short",
      }).format(new Date());
    } catch {
      return format(new Date(), "EEEE, d MMM");
    }
  })();

  const handleHeroMic = () => {
    if (!canWrite) {
      toast({ message: t("viewerRecordHint"), variant: "info" });
      return;
    }
    stop();
    unlockAudio();
    openOverlay("auto", "recording");
  };

  const handleRegenerateBriefing = async () => {
    setGeneratingBriefing(true);
    try {
      await regenerateBriefing();
      toast({ message: t("briefingUpdatedToast"), variant: "success" });
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Could not refresh briefing",
        variant: "error",
      });
    } finally {
      setGeneratingBriefing(false);
    }
  };

  return (
    <div className="space-y-3.5 animate-fade-in">
      <section className="flex items-end justify-between gap-2 pt-0.5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-deep-brown-500">
            {todayLabel}
          </p>
          <h1 className="font-heading text-3xl font-bold text-deep-brown-900 mt-0.5">
            {t("namasteGreeting", { name: member?.name || "Amma" })}
          </h1>
        </div>
        <span className="text-xs font-medium text-saffron-700 bg-saffron-50 border border-saffron-200 px-2.5 py-1 rounded-full shrink-0">
          {t("languagesBadge")}
        </span>
      </section>

      <BriefingCard
        briefing={briefing}
        isGenerating={generatingBriefing}
        isLoading={isLoading && !hasLoaded}
        onGenerate={() => void handleRegenerateBriefing()}
      />

      <TodayStrip
        dueCount={briefing.stats.dueCount}
        overdueCount={briefing.stats.overdueCount}
        receivableMinor={briefing.stats.receivableMinor}
        gasDaysAgo={briefing.stats.gasDaysAgo}
        onSelectFilter={(tab) => navigate(`/entries?tab=${tab}`)}
      />

      <Card variant="ledger" className="py-3.5 px-4 text-center space-y-2">
        <div className="space-y-0.5">
          <p className="font-heading text-lg font-semibold text-deep-brown-900">
            {canWrite ? t("tellMunshi") : t("readOnlyAccess")}
          </p>
          <p className="text-xs text-deep-brown-500">
            {canWrite ? t("speakAnyLang") : t("readOnlyHint")}
          </p>
        </div>

        {canWrite && (
          <>
            <div className="py-1 flex justify-center">
              <MicButton size="hero" onClick={handleHeroMic} ariaLabel={t("speakToMunshi")} />
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setTypeInsteadOpen(true)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-saffron-700 hover:text-saffron-800 underline underline-offset-4"
              >
                <Keyboard className="w-4 h-4" />
                <span>{t("typeInstead")}</span>
              </button>
            </div>
          </>
        )}
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-saffron-600 shrink-0" />
            <h2 className="font-heading text-xl font-bold text-deep-brown-900">
              {t("alertsTitle")}
            </h2>
          </div>
          {alerts.length > 0 && (
            <button
              type="button"
              onClick={openAlerts}
              className="inline-flex items-center gap-1 text-xs font-semibold text-saffron-700 hover:text-saffron-800"
            >
              <span>{t("viewAllAlerts", { count: alerts.length })}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {isLoading && !hasLoaded ? (
            <LoadingSkeleton variant="card" count={2} />
          ) : previewAlerts.length === 0 ? (
            <Card variant="ledger" className="p-4 text-center space-y-1">
              <p className="text-sm font-semibold text-deep-brown-800">{t("alertsEmpty")}</p>
              <p className="text-xs text-deep-brown-500">{t("alertsAllCaughtUp")}</p>
            </Card>
          ) : (
            previewAlerts.map((alert) => (
              <AlertRow
                key={alert.id}
                alert={alert}
                settling={settlingEntryId === alert.entryId}
                onSettle={(target) => void settleAlert(target)}
                onOpenEntry={(entryId) => navigate(`/entries?highlight=${entryId}`)}
              />
            ))
          )}
        </div>
      </section>

      <TypeInsteadSheet
        isOpen={typeInsteadOpen}
        onClose={() => setTypeInsteadOpen(false)}
        onSubmit={(text) => {
          openOverlay("capture", "processing");
          void submitTypedText(text);
        }}
      />
    </div>
  );
}
