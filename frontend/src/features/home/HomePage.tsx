import { useEffect, useState } from "react";
import { format } from "date-fns";
import { ChevronRight, Keyboard } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AuthorChip } from "@/components/common/AuthorChip";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { DateLabel } from "@/components/common/DateLabel";
import { Money } from "@/components/common/Money";
import { Card } from "@/components/ui/Card";
import { toast } from "@/components/ui/Toast";
import { useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { useVoiceStore } from "@/hooks/stores/voiceStore";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useVoiceTurn } from "@/hooks/useVoiceTurn";
import { MicButton } from "@/features/voice/MicButton";
import { TypeInsteadSheet } from "@/features/voice/TypeInsteadSheet";
import { BriefingCard } from "./BriefingCard";
import { TodayStrip } from "./TodayStrip";

export function HomePage() {
  const navigate = useNavigate();
  const { member } = useAuthStore();
  const { entries, briefing, hasLoaded, refreshLedger, regenerateBriefing } = useLedgerStore();
  const openOverlay = useVoiceStore((s) => s.openOverlay);
  const { stop, unlockAudio } = useAudioPlayer();
  const { submitTypedText } = useVoiceTurn();

  const [typeInsteadOpen, setTypeInsteadOpen] = useState(false);

  useEffect(() => {
    if (!hasLoaded) {
      void refreshLedger();
    }
  }, [hasLoaded, refreshLedger]);

  const recentEntries = entries.slice(0, 5);
  const todayLabel = format(new Date(), "EEEE, d MMM");

  const handleHeroMic = () => {
    stop();
    unlockAudio();
    openOverlay("auto", "recording");
  };

  const handleRegenerateBriefing = async () => {
    try {
      await regenerateBriefing();
      toast({ message: "Briefing updated from latest household ledger", variant: "success" });
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Could not refresh briefing",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <section className="flex items-end justify-between gap-2 pt-1">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-deep-brown-500">
            {todayLabel}
          </p>
          <h1 className="font-heading text-3xl font-bold text-deep-brown-900 mt-0.5">
            Namaste, {member?.name || "Family"}
          </h1>
        </div>
        <span className="text-xs font-medium text-saffron-700 bg-saffron-50 border border-saffron-200 px-2.5 py-1 rounded-full">
          22 Languages Ready
        </span>
      </section>

      <BriefingCard briefing={briefing} onGenerate={() => void handleRegenerateBriefing()} />

      <TodayStrip
        dueCount={briefing.stats.dueCount}
        overdueCount={briefing.stats.overdueCount}
        receivableMinor={briefing.stats.receivableMinor}
        gasDaysAgo={briefing.stats.gasDaysAgo}
        onSelectFilter={(tab) => navigate(`/entries?tab=${tab}`)}
      />

      <Card variant="ledger" className="py-5 px-5 text-center space-y-3">
        <div className="space-y-1">
          <p className="font-heading text-lg font-semibold text-deep-brown-900">
            Tell your Munshi what happened
          </p>
          <p className="text-xs text-deep-brown-500">
            Speak naturally in Hindi, Tamil, Telugu, Hinglish, or any Indian language
          </p>
        </div>

        <div className="py-2 flex justify-center">
          <MicButton size="hero" onClick={handleHeroMic} />
        </div>

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setTypeInsteadOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-saffron-700 hover:text-saffron-800 underline underline-offset-4"
          >
            <Keyboard className="w-4 h-4" />
            <span>Type instead</span>
          </button>
        </div>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-xl font-bold text-deep-brown-900">
            Recent Ledger Entries
          </h2>
          <button
            type="button"
            onClick={() => navigate("/entries")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-saffron-700 hover:text-saffron-800"
          >
            <span>View all ({entries.length})</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {recentEntries.map((entry) => (
            <Card
              key={entry.id}
              variant="ledger"
              onClick={() => navigate(`/entries?highlight=${entry.id}`)}
              className="p-3.5"
            >
              <div className="flex items-start gap-3">
                <CategoryIcon type={entry.type} size="md" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-deep-brown-900 leading-snug truncate">
                      {entry.title}
                    </h3>
                    <Money amountMinor={entry.amountMinor} entryType={entry.type} size="sm" />
                  </div>
                  {entry.description && (
                    <p className="text-xs text-deep-brown-500 mt-0.5 truncate">
                      {entry.description}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <AuthorChip name={entry.addedByName} />
                    <DateLabel date={entry.dueDate || entry.entryDate} />
                  </div>
                </div>
              </div>
            </Card>
          ))}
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
