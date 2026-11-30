import { useRef, useState } from "react";
import { ArrowUp, Loader2, MessageCircle, Pause, Volume2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AuthorChip } from "@/components/common/AuthorChip";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { Money } from "@/components/common/Money";
import { Card } from "@/components/ui/Card";
import { toast } from "@/components/ui/Toast";
import { MicButton } from "@/features/voice/MicButton";
import { useAuthStore } from "@/hooks/stores/authStore";
import { useLedgerStore } from "@/hooks/stores/ledgerStore";
import { usePrefsStore } from "@/hooks/stores/prefsStore";
import { useVoiceStore } from "@/hooks/stores/voiceStore";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";

const QUICK_CHIPS = [
  "Who owes us money?",
  "When did we book gas?",
  "What bills are due?",
];

export function AskPage() {
  const navigate = useNavigate();
  const { member } = useAuthStore();
  const { askHistory, askLedger } = useLedgerStore();
  const replyLanguage = usePrefsStore((s) => s.replyLanguage);
  const openOverlay = useVoiceStore((s) => s.openOverlay);
  const { isPlaying, currentId, playUrl, stop, unlockAudio } = useAudioPlayer();
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const askLockRef = useRef(false);

  const runAsk = async (q: string, clearOnSuccess = false) => {
    if (askLockRef.current) return;
    askLockRef.current = true;
    setAsking(true);
    try {
      const reply = await askLedger(q, replyLanguage);
      if (clearOnSuccess) {
        setQuestion("");
      }
      if (reply.tts?.audioUrl) {
        void playUrl(reply.tts.audioUrl, reply.id);
      }
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Could not answer question",
        variant: "error",
      });
    } finally {
      askLockRef.current = false;
      setAsking(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || askLockRef.current) return;
    unlockAudio();
    void runAsk(trimmed, true);
  };

  const handleChip = (chip: string) => {
    if (askLockRef.current) return;
    unlockAudio();
    void runAsk(chip);
  };

  const handleMicAsk = () => {
    if (member?.role === "viewer") {
      toast({ message: "Viewer accounts can type questions below", variant: "info" });
      return;
    }
    stop();
    unlockAudio();
    openOverlay("ask", "recording");
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <section className="space-y-1">
        <h1 className="font-heading text-3xl font-bold text-deep-brown-900">Ask Your Home</h1>
        <p className="text-sm text-deep-brown-600">
          Ask in any language — answers are grounded strictly in your household ledger.
        </p>
      </section>

      <Card variant="ledger" className="p-4 space-y-4">
        <div className="flex flex-col items-center gap-2 py-1">
          <MicButton size="page" onClick={handleMicAsk} ariaLabel="Ask by voice" />
          <p className="text-xs font-medium text-deep-brown-500">
            Tap mic to ask aloud
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            id="ask-question-input"
            name="question"
            type="text"
            aria-label="Ask a question about your family ledger"
            readOnly={asking}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask e.g. Who owes us money?"
            className="flex-1 h-12 rounded-xl border border-deep-brown-200 bg-cream-50 px-4 text-sm text-deep-brown-900 placeholder:text-deep-brown-400 focus:border-saffron-500 focus:bg-white focus:ring-2 focus:ring-saffron-500/20 read-only:opacity-70"
          />
          <button
            type="submit"
            disabled={!question.trim() || asking}
            aria-busy={asking}
            aria-label={asking ? "Searching ledger" : "Ask question"}
            className="touch-target w-12 h-12 rounded-xl bg-gradient-saffron text-white shadow-card flex items-center justify-center disabled:opacity-45 hover:shadow-card-hover active:scale-95 transition-all"
          >
            {asking ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowUp className="w-5 h-5" />}
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={asking}
              onClick={() => handleChip(chip)}
              className="rounded-full px-3.5 py-1.5 text-xs font-semibold bg-cream-200 text-deep-brown-800 border border-deep-brown-200/80 hover:bg-amber-100 transition-colors disabled:opacity-60"
            >
              {chip}
            </button>
          ))}
        </div>
      </Card>

      {asking && (
        <div className="space-y-2" role="status" aria-live="polite">
          <p className="text-xs font-medium text-saffron-700 flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Searching your household ledger...</span>
          </p>
          <LoadingSkeleton variant="card" count={1} />
        </div>
      )}

      {askHistory.length === 0 && !asking ? (
        <EmptyState
          icon={MessageCircle}
          title="Ask anything about your home"
          subtitle="Try asking who owes money, when gas was booked, or where important papers are kept."
        />
      ) : (
        <div className="space-y-5">
          {askHistory.map((item) => {
            const playingThis = isPlaying && currentId === item.id;
            return (
              <div key={item.id} className="space-y-2.5">
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-deep-brown-900 text-cream-50 px-4 py-2.5 text-sm font-medium shadow-card-sm">
                    {item.question}
                  </div>
                </div>

                <Card variant="ledger" className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-saffron-700">
                      Munshi Answer
                    </span>
                    {item.tts && (
                      <button
                        type="button"
                        onClick={() =>
                          playingThis ? stop() : void playUrl(item.tts?.audioUrl, item.id)
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-cream-200 hover:bg-amber-100 px-3 py-1 text-xs font-semibold text-deep-brown-900 border border-deep-brown-200/70 transition-colors"
                      >
                        {playingThis ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>Playing...</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5 text-saffron-600" />
                            <span>Listen</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <p className="text-sm text-deep-brown-900 leading-relaxed">{item.answerText}</p>

                  {item.citedEntries.length > 0 && (
                    <div className="pt-2 border-t border-deep-brown-100 space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-deep-brown-500">
                        Cited Ledger Sources
                      </p>
                      <div className="space-y-2">
                        {item.citedEntries.map((entry) => (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => navigate(`/entries?highlight=${entry.id}`)}
                            className="w-full text-left rounded-xl bg-cream-100 hover:bg-cream-200/80 border border-deep-brown-200/60 p-2.5 flex items-center justify-between gap-2.5 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CategoryIcon type={entry.type} size="sm" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-deep-brown-900 truncate">
                                  {entry.title}
                                </p>
                                <AuthorChip name={entry.addedByName} compact />
                              </div>
                            </div>
                            <Money amountMinor={entry.amountMinor} entryType={entry.type} size="sm" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
