import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Keyboard,
  Loader2,
  Mic,
  Pause,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { getErrorMessage } from "@/api/errors";
import { AuthorChip } from "@/components/common/AuthorChip";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { Money } from "@/components/common/Money";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAuthStore } from "@/hooks/stores/authStore";
import { usePrefsStore } from "@/hooks/stores/prefsStore";
import { useVoiceStore } from "@/hooks/stores/voiceStore";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useRecorder } from "@/hooks/useRecorder";
import { useVoiceTurn } from "@/hooks/useVoiceTurn";
import type { DraftItem } from "@/types/domain";
import { DraftItemCard } from "./DraftItemCard";
import { DraftItemEditSheet } from "./DraftItemEditSheet";
import { LargeAmountDialog } from "./LargeAmountDialog";

interface VoiceOverlayProps {
  onRequestTypeInstead: () => void;
}

export function VoiceOverlay({ onRequestTypeInstead }: VoiceOverlayProps) {
  const { member } = useAuthStore();
  const holdToTalk = usePrefsStore((s) => s.holdToTalk);
  const {
    isOpen,
    phase,
    transcript,
    readBackText,
    tts,
    draftItems,
    answerText,
    citedEntries,
    errorCode,
    errorMessage,
    pendingAudioBlob,
    closeOverlay,
    toggleDraftItem,
    updateDraftItem,
    setPhase,
  } = useVoiceStore();

  const {
    busyAction,
    submitVoiceBlob,
    simulateSampleCapture,
    confirmDrafts,
    cancelDrafts,
  } = useVoiceTurn();
  const { isPlaying, currentId, playUrl, stop, unlockAudio } = useAudioPlayer();

  const [editingItem, setEditingItem] = useState<DraftItem | null>(null);
  const [largeAmountPending, setLargeAmountPending] = useState<number | null>(null);

  const recorder = useRecorder({
    autoStopOnSilence: !holdToTalk,
    onRecordingComplete: (blob, durationMs) => {
      void submitVoiceBlob(blob, durationMs);
    },
    onTooShort: () => {
      useVoiceStore
        .getState()
        .setError("EMPTY_TRANSCRIPT", "Speak a little longer — at least 1 second.");
    },
  });

  useEffect(() => {
    if (isOpen && phase === "recording" && !recorder.isRecording) {
      unlockAudio();
      void recorder.startRecording();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, phase]);

  useEffect(() => {
    if (!holdToTalk || !isOpen || phase !== "recording" || !recorder.isRecording) return;
    const handleRelease = () => {
      recorder.stopRecording();
    };
    window.addEventListener("pointerup", handleRelease, { once: true });
    window.addEventListener("pointercancel", handleRelease, { once: true });
    return () => {
      window.removeEventListener("pointerup", handleRelease);
      window.removeEventListener("pointercancel", handleRelease);
    };
  }, [holdToTalk, isOpen, phase, recorder]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (busyAction !== null) return;
    if (recorder.isRecording) recorder.cancelRecording();
    stop();
    closeOverlay();
  };

  const handleSaveTap = () => {
    if (busyAction !== null) return;
    const largeItem = draftItems.find(
      (i) => i.included && (i.amountMinor ?? 0) >= 10000000,
    );
    if (largeItem && largeItem.amountMinor) {
      setLargeAmountPending(largeItem.amountMinor);
      return;
    }
    void confirmDrafts();
  };

  const friendlyErr = errorCode ? getErrorMessage(errorCode, errorMessage || undefined) : null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
        <div
          className="fixed inset-0 bg-deep-brown-950/60 backdrop-blur-sm animate-fade-in"
          onClick={handleClose}
          aria-hidden="true"
        />

        <div
          role="dialog"
          aria-modal="true"
          aria-label="Voice Assistant"
          className="relative z-10 w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-cream-50 border border-amber-300/60 shadow-glass-lg max-h-[92dvh] flex flex-col animate-slide-up safe-bottom overflow-hidden"
        >
          {/* Classic top accent bar */}
          <div className="h-1.5 bg-gradient-saffron w-full" />

          {/* Header */}
          <div className="px-5 py-3.5 border-b border-deep-brown-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-heading text-lg font-bold text-deep-brown-900">
                Ghar Ka Munshi
              </span>
              <Badge variant="default">Voice Clerk</Badge>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close voice overlay"
              className="touch-target rounded-full p-2 text-deep-brown-600 hover:bg-cream-200"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="px-5 py-5 overflow-y-auto scrollbar-warm space-y-5">
            {phase === "recording" && (
              <div className="py-4 text-center space-y-5">
                {recorder.permissionDenied || !recorder.micSupported ? (
                  <div className="space-y-4">
                    <div className="mx-auto w-20 h-20 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center">
                      <Sparkles className="w-9 h-9" />
                    </div>
                    <div>
                      <h3 className="font-heading text-xl font-bold text-deep-brown-900">
                        Microphone Not Available Here
                      </h3>
                      <p className="text-sm text-deep-brown-600 mt-1 max-w-xs mx-auto">
                        Try our live Hinglish demo voice capture or type your note instead.
                      </p>
                    </div>
                    <div className="flex flex-col gap-2.5 max-w-xs mx-auto">
                      <Button
                        variant="primary"
                        size="lg"
                        icon={<Sparkles className="w-4 h-4" />}
                        onClick={() => void simulateSampleCapture()}
                      >
                        Run Sample Hinglish Demo
                      </Button>
                      <Button
                        variant="secondary"
                        size="md"
                        icon={<Keyboard className="w-4 h-4" />}
                        onClick={() => {
                          handleClose();
                          onRequestTypeInstead();
                        }}
                      >
                        Type Instead
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="relative mx-auto w-28 h-28 flex items-center justify-center">
                      <span className="absolute inset-0 rounded-full bg-red-500/20 animate-mic-ripple" />
                      <button
                        type="button"
                        onClick={() => recorder.stopRecording()}
                        aria-label="Stop recording"
                        className="relative z-10 w-24 h-24 rounded-full bg-gradient-to-br from-red-500 to-rose-600 text-white shadow-mic-active flex items-center justify-center active:scale-95 transition-transform"
                      >
                        <Square className="w-8 h-8 fill-white" />
                      </button>
                    </div>

                    {/* 5 Animated Waveform Bars */}
                    <div className="flex items-center justify-center gap-1.5 h-10">
                      <span className="w-1.5 h-7 rounded-full bg-saffron-500 animate-wave-1" />
                      <span className="w-1.5 h-9 rounded-full bg-amber-500 animate-wave-2" />
                      <span className="w-1.5 h-10 rounded-full bg-saffron-600 animate-wave-3" />
                      <span className="w-1.5 h-8 rounded-full bg-amber-500 animate-wave-4" />
                      <span className="w-1.5 h-6 rounded-full bg-saffron-500 animate-wave-5" />
                    </div>

                    <div>
                      <p className="font-heading text-xl font-bold text-deep-brown-900">
                        {recorder.countdownSec !== null
                          ? `Stopping in ${recorder.countdownSec}...`
                          : holdToTalk
                            ? "Release mic when done speaking"
                            : "Listening in any Indian language..."}
                      </p>
                      <p className="text-sm text-deep-brown-500 mt-1 tabular-nums">
                        0:{String(recorder.elapsedSec).padStart(2, "0")} / 0:30
                      </p>
                      <p className="text-xs text-deep-brown-500 mt-2 italic">
                        Try: "Aaj gas book kiya, Ravi ko 500 rupaye diye..."
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={handleClose}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="md"
                        onClick={() => recorder.stopRecording()}
                      >
                        Done Speaking
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Sparkles className="w-4 h-4" />}
                        onClick={() => {
                          recorder.cancelRecording();
                          void simulateSampleCapture();
                        }}
                      >
                        Demo Sample
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}

            {(phase === "uploading" || phase === "processing") && (
              <div className="py-10 text-center space-y-4">
                <div className="mx-auto w-16 h-16 rounded-full bg-saffron-100 text-saffron-600 flex items-center justify-center">
                  <Loader2 className="w-8 h-8 animate-spin" />
                </div>
                <div>
                  <h3 className="font-heading text-xl font-bold text-deep-brown-900">
                    {phase === "uploading" ? "Sending voice note..." : "Munshi is writing your ledger..."}
                  </h3>
                  <p className="text-sm text-deep-brown-500 mt-1">
                    Extracting amounts, dates, and family records
                  </p>
                </div>
              </div>
            )}

            {phase === "review" && (
              <div className="space-y-4">
                {/* What I heard */}
                <div className="rounded-2xl bg-cream-200/70 border border-deep-brown-200/70 p-3.5">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-deep-brown-500">
                    What I heard
                  </p>
                  <p className="text-sm italic text-deep-brown-900 mt-1 leading-relaxed">
                    "{transcript}"
                  </p>
                </div>

                {/* Human Voice Read-Back */}
                {readBackText && (
                  <div className="rounded-2xl bg-gradient-to-br from-saffron-50 to-amber-50 border border-saffron-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-saffron-800 flex items-center gap-1.5">
                        <Volume2 className="w-4 h-4" />
                        Munshi Read-Back
                      </span>
                      {tts?.audioUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            isPlaying && currentId === "voice-review"
                              ? stop()
                              : void playUrl(tts.audioUrl, "voice-review")
                          }
                          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-saffron-700 border border-saffron-200 shadow-card-sm hover:bg-saffron-100"
                        >
                          {isPlaying && currentId === "voice-review" ? (
                            <>
                              <Pause className="w-3.5 h-3.5" />
                              <span>Playing...</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>Replay Voice</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-deep-brown-900 leading-relaxed">{readBackText}</p>
                  </div>
                )}

                {/* Extracted Draft Cards */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-deep-brown-500">
                      Draft Ledger Items ({draftItems.filter((d) => d.included).length})
                    </p>
                    <AuthorChip name={member?.name || "Amma"} compact />
                  </div>
                  {draftItems.map((item) => (
                    <DraftItemCard
                      key={item.id}
                      item={item}
                      onToggle={toggleDraftItem}
                      onEdit={setEditingItem}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 bg-cream-200/50 rounded-xl py-2 px-3">
                  <p className="text-xs font-medium text-deep-brown-600">
                    Say &ldquo;Yes&rdquo; / &ldquo;Haan&rdquo; / &ldquo;Aamaa&rdquo; / &ldquo;Avunu&rdquo; or edit by voice
                  </p>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => {
                      stop();
                      unlockAudio();
                      setPhase("recording");
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-saffron-100 hover:bg-saffron-200 disabled:opacity-50 text-saffron-800 px-3 py-1 text-xs font-semibold shrink-0 transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Reply by Voice</span>
                  </button>
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <Button
                    variant="secondary"
                    size="lg"
                    className="flex-1"
                    loading={busyAction === "cancelling"}
                    disabled={busyAction !== null}
                    onClick={() => void cancelDrafts()}
                  >
                    {busyAction === "cancelling" ? "Cancelling..." : "Cancel"}
                  </Button>
                  <Button
                    variant="forest"
                    size="lg"
                    className="flex-1"
                    loading={busyAction === "saving"}
                    disabled={busyAction !== null}
                    icon={<CheckCircle2 className="w-5 h-5" />}
                    onClick={handleSaveTap}
                  >
                    {busyAction === "saving"
                      ? "Saving..."
                      : `${draftItems.some((d) => d.included && d.targetEntry) ? "Update & Save" : "Save"} (${draftItems.filter((d) => d.included).length})`}
                  </Button>
                </div>
              </div>
            )}

            {phase === "answer" && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-cream-200/70 p-3.5 border border-deep-brown-200/60">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-deep-brown-500">
                    Your Question
                  </p>
                  <p className="text-sm font-medium text-deep-brown-900 mt-0.5">"{transcript}"</p>
                </div>

                <div className="ledger-paper rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-saffron-700">Munshi Answer</span>
                    {tts?.audioUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          isPlaying && currentId === "voice-answer"
                            ? stop()
                            : void playUrl(tts.audioUrl, "voice-answer")
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-saffron-50 px-3 py-1 text-xs font-semibold text-saffron-700 border border-saffron-200"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{isPlaying && currentId === "voice-answer" ? "Playing..." : "Listen"}</span>
                      </button>
                    )}
                  </div>
                  <p className="text-base text-deep-brown-900 leading-relaxed">{answerText}</p>
                </div>

                {citedEntries.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-deep-brown-500">
                      Cited Household Records
                    </p>
                    {citedEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="ledger-paper rounded-xl p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CategoryIcon type={entry.type} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-deep-brown-900 truncate">
                              {entry.title}
                            </p>
                            <AuthorChip name={entry.addedByName} />
                          </div>
                        </div>
                        <Money amountMinor={entry.amountMinor} entryType={entry.type} size="sm" />
                      </div>
                    ))}
                  </div>
                )}

                <Button variant="primary" size="lg" className="w-full" onClick={handleClose}>
                  Done
                </Button>
              </div>
            )}

            {phase === "error" && friendlyErr && (
              <div className="py-6 text-center space-y-4">
                <h3 className="font-heading text-xl font-bold text-deep-brown-900">
                  {friendlyErr.title}
                </h3>
                <p className="text-sm text-deep-brown-600 max-w-xs mx-auto">{friendlyErr.message}</p>
                <div className="flex items-center justify-center gap-2.5 pt-2">
                  {pendingAudioBlob && errorCode !== "EMPTY_TRANSCRIPT" ? (
                    <Button
                      variant="primary"
                      icon={<RotateCcw className="w-4 h-4" />}
                      onClick={() => void submitVoiceBlob(pendingAudioBlob, 3000)}
                    >
                      Retry Upload
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      icon={<RotateCcw className="w-4 h-4" />}
                      onClick={() => {
                        useVoiceStore.getState().setPendingAudioBlob(null);
                        setPhase("recording");
                      }}
                    >
                      Try Again
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    icon={<Keyboard className="w-4 h-4" />}
                    onClick={() => {
                      handleClose();
                      onRequestTypeInstead();
                    }}
                  >
                    Type Instead
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <DraftItemEditSheet
        item={editingItem}
        onClose={() => setEditingItem(null)}
        onSave={updateDraftItem}
      />

      <LargeAmountDialog
        isOpen={largeAmountPending !== null}
        amountMinor={largeAmountPending ?? 0}
        onConfirm={() => {
          setLargeAmountPending(null);
          void confirmDrafts();
        }}
        onCancel={() => setLargeAmountPending(null)}
      />
    </>
  );
}

