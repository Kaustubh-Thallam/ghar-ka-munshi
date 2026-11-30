import { Loader2, Pause, Play, RefreshCw, Sun } from "lucide-react";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { Card } from "@/components/ui/Card";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useT } from "@/lib/i18n";
import type { BriefingSummary } from "@/types/domain";

interface BriefingCardProps {
  briefing: BriefingSummary;
  onGenerate: () => void;
  isGenerating?: boolean;
  isLoading?: boolean;
}

export function BriefingCard({
  briefing,
  onGenerate,
  isGenerating = false,
  isLoading = false,
}: BriefingCardProps) {
  const { t } = useT();
  const { isPlaying, isLoading: isAudioLoading, currentId, playUrl, stop } = useAudioPlayer();
  const playingThis = isPlaying && currentId === "briefing-today";
  const loadingThis = isAudioLoading && currentId === "briefing-today";
  const hasAudio = Boolean(briefing.tts?.audioUrl);

  const handleTogglePlay = () => {
    if (!hasAudio || loadingThis) return;
    if (playingThis) {
      stop();
    } else {
      void playUrl(briefing.tts?.audioUrl, "briefing-today");
    }
  };

  return (
    <Card variant="ledger" className="p-0 overflow-hidden">
      <div className="h-1 bg-gradient-saffron" />
      <div className="p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Sun className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-heading text-base font-bold text-deep-brown-900 leading-tight">
                {t("morningBriefing")}
              </h2>
              <p className="text-[11px] text-deep-brown-500">{t("dailySummary")}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-deep-brown-600 hover:bg-cream-200 disabled:opacity-50 transition-colors"
            title={t("generateBriefing")}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? "animate-spin" : ""}`} />
            <span>{isGenerating ? t("updating") : t("generateBriefing")}</span>
          </button>
        </div>

        {isLoading && briefing.id === "brf-initial" ? (
          <LoadingSkeleton variant="text" count={2} />
        ) : (
          <p className="text-sm text-deep-brown-800 leading-relaxed">{briefing.summaryText}</p>
        )}

        <div className="pt-1 flex items-center justify-between">
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={!hasAudio || loadingThis}
            aria-busy={loadingThis}
            className="inline-flex items-center gap-2.5 rounded-full bg-deep-brown-900 hover:bg-deep-brown-800 disabled:opacity-50 text-cream-50 pl-2 pr-4 py-1.5 text-xs font-semibold shadow-card-sm transition-colors"
          >
            <span className="w-7 h-7 rounded-full bg-gradient-saffron text-white flex items-center justify-center">
              {loadingThis ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : playingThis ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 ml-0.5" />
              )}
            </span>
            <span>
              {!hasAudio
                ? t("audioUnavailable")
                : loadingThis
                  ? t("loadingAudio")
                  : playingThis
                    ? t("playingBriefing")
                    : t("listenBriefing")}
            </span>
          </button>

          {playingThis && (
            <div className="flex items-center gap-1 h-5">
              <span className="w-1 h-3 rounded-full bg-saffron-500 animate-wave-1" />
              <span className="w-1 h-4 rounded-full bg-amber-500 animate-wave-2" />
              <span className="w-1 h-5 rounded-full bg-saffron-600 animate-wave-3" />
              <span className="w-1 h-3 rounded-full bg-amber-500 animate-wave-4" />
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

