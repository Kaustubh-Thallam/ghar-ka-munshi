import { useCallback, useRef, useState } from "react";
import { ApiError } from "@/api/client";
import { endpoints } from "@/api/endpoints";
import { useLedgerStore } from "./stores/ledgerStore";
import { usePrefsStore } from "./stores/prefsStore";
import { useVoiceStore } from "./stores/voiceStore";
import { useAudioPlayer } from "./useAudioPlayer";
import { getFileExtension } from "@/lib/mime";
import { syncAutoUiLanguage } from "@/lib/i18n";
import { toast } from "@/components/ui/Toast";
import type { VoiceTurnResult } from "@/types/domain";

export type VoiceBusyAction = "saving" | "cancelling" | null;

export function useVoiceTurn() {
  const { replyLanguage, autoplayReplies } = usePrefsStore();
  const [busyAction, setBusyAction] = useState<VoiceBusyAction>(null);
  const actionLockRef = useRef(false);
  const {
    mode,
    activeCaptureId,
    draftItems,
    setPhase,
    setPendingAudioBlob,
    setLastTypedText,
    setReviewData,
    setAnswerData,
    setError,
    closeOverlay,
    reset,
  } = useVoiceStore();
  const { refreshLedger, undoLastBatch, recordAskMessage } = useLedgerStore();
  const { playUrl } = useAudioPlayer();

  const handleTurnResult = useCallback(
    async (result: VoiceTurnResult, fallbackTranscript = "") => {
      if (result.detectedLanguage && syncAutoUiLanguage(result.detectedLanguage)) {
        void useLedgerStore.getState().regenerateBriefing().catch(() => {});
      }

      if (result.kind === "capture_created" || result.kind === "capture_updated") {
        setReviewData({
          captureId: result.captureId || "",
          transcript: result.transcript || fallbackTranscript,
          detectedLanguage: result.detectedLanguage || "hi-IN",
          readBackText: result.readBackText || result.replyText || "",
          tts: result.tts,
          draftItems: result.draftItems || [],
        });
        if (autoplayReplies && result.tts?.audioUrl) {
          void playUrl(result.tts.audioUrl, "voice-review");
        }
        return;
      }

      if (result.kind === "needs_large_amount_ack") {
        setReviewData({
          captureId: result.captureId || "",
          transcript: result.transcript || fallbackTranscript,
          detectedLanguage: result.detectedLanguage || "en-IN",
          readBackText: result.replyText || result.readBackText || "",
          tts: result.tts,
          draftItems: result.draftItems || [],
        });
        toast({
          message: "Amount ≥ ₹1,00,000 detected — tap Save to confirm large amount",
          variant: "info",
        });
        return;
      }

      if (result.kind === "capture_confirmed") {
        await refreshLedger();
        closeOverlay();
        reset();
        const count = result.savedCount ?? result.entries?.length ?? 1;
        if (autoplayReplies && result.tts?.audioUrl) {
          void playUrl(result.tts.audioUrl, "voice-confirmed");
        }
        toast({
          message: `Saved ${count} item${count > 1 ? "s" : ""} to your family ledger`,
          variant: "success",
          actionLabel: "Undo",
          onAction: () => {
            void undoLastBatch()
              .then((res) => {
                toast({ message: `Removed ${res.count} item(s)`, variant: "info" });
              })
              .catch((err) => {
                toast({
                  message: err instanceof Error ? err.message : "Could not undo",
                  variant: "error",
                });
              });
          },
        });
        return;
      }

      if (result.kind === "capture_cancelled") {
        closeOverlay();
        reset();
        toast({ message: "Cancelled draft", variant: "info" });
        return;
      }

      if (result.kind === "undo_done") {
        await refreshLedger();
        closeOverlay();
        reset();
        toast({
          message: `Removed "${result.undoneTitle || "last entry"}"`,
          variant: "info",
        });
        return;
      }

      if (result.kind === "briefing") {
        await refreshLedger();
        setAnswerData({
          transcript: result.transcript || "Morning briefing",
          answerText: result.readBackText || result.replyText || "",
          citedEntries: [],
          tts: result.tts,
        });
        if (autoplayReplies && result.tts?.audioUrl) {
          void playUrl(result.tts.audioUrl, "voice-answer");
        }
        return;
      }

      if (result.kind === "answer") {
        const questionText = result.transcript || fallbackTranscript;
        const answerText = result.answerText || result.replyText || "";
        const citedEntries = result.citedEntries || [];
        setAnswerData({
          transcript: questionText,
          answerText,
          citedEntries,
          tts: result.tts,
        });
        recordAskMessage({
          id: `voice-ask-${Date.now()}`,
          question: questionText,
          answerText,
          citedEntries,
          tts: result.tts,
          createdAt: new Date().toISOString(),
        });
        if (autoplayReplies && result.tts?.audioUrl) {
          void playUrl(result.tts.audioUrl, "voice-answer");
        }
        return;
      }

      setError(
        "EMPTY_TRANSCRIPT",
        result.replyText || "Could not understand that clearly. Please try again.",
      );
    },
    [
      autoplayReplies,
      closeOverlay,
      playUrl,
      recordAskMessage,
      refreshLedger,
      reset,
      setAnswerData,
      setError,
      setReviewData,
      undoLastBatch,
    ],
  );

  const handleTurnError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError) {
        setError(err.code, err.message);
        return;
      }
      setError("NETWORK_ERROR", err instanceof Error ? err.message : "Request failed");
    },
    [setError],
  );

  const submitVoiceBlob = useCallback(
    async (blob: Blob, durationMs: number) => {
      if (actionLockRef.current) return;
      actionLockRef.current = true;
      setPendingAudioBlob(blob);
      setPhase("uploading");

      const formData = new FormData();
      formData.append("audio", blob, `voice.${getFileExtension(blob.type)}`);
      formData.append(
        "context",
        JSON.stringify({
          mode,
          activeCaptureId,
          clientRecordedAt: new Date().toISOString(),
          durationMs,
          languageHint: replyLanguage,
        }),
      );

      try {
        setPhase("processing");
        const result = await endpoints.voiceTurn(formData);
        await handleTurnResult(result);
      } catch (err) {
        handleTurnError(err);
      } finally {
        actionLockRef.current = false;
      }
    },
    [
      activeCaptureId,
      handleTurnError,
      handleTurnResult,
      mode,
      replyLanguage,
      setPendingAudioBlob,
      setPhase,
    ],
  );

  const submitTypedText = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || actionLockRef.current) return;
      actionLockRef.current = true;
      setLastTypedText(trimmed);
      setPhase("processing");

      try {
        const result = await endpoints.textTurn({
          text: trimmed,
          mode,
          activeCaptureId,
          languageHint: replyLanguage,
        });
        await handleTurnResult(result, trimmed);
      } catch (err) {
        handleTurnError(err);
      } finally {
        actionLockRef.current = false;
      }
    },
    [
      activeCaptureId,
      handleTurnError,
      handleTurnResult,
      mode,
      replyLanguage,
      setLastTypedText,
      setPhase,
    ],
  );

  const simulateSampleCapture = useCallback(async () => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setPhase("processing");
    try {
      const result = await endpoints.textTurn({
        text: "Aaj gas book kiya, Ravi ko 500 rupaye diye, aur EB bill 15 tarikh ko hai.",
        mode: "capture",
        languageHint: replyLanguage,
      });
      await handleTurnResult(result);
    } catch (err) {
      handleTurnError(err);
    } finally {
      actionLockRef.current = false;
    }
  }, [handleTurnError, handleTurnResult, replyLanguage, setPhase]);

  const confirmDrafts = useCallback(async () => {
    if (actionLockRef.current) return;
    const included = draftItems.filter((d) => d.included);
    if (!included.length) {
      closeOverlay();
      reset();
      return;
    }

    if (!activeCaptureId) {
      setError("UNKNOWN", "No active capture found to save.");
      return;
    }

    actionLockRef.current = true;
    setBusyAction("saving");
    try {
      await endpoints.editCapture(activeCaptureId, { items: draftItems });
      const confirmed = await endpoints.confirmCapture(activeCaptureId, {
        acknowledgeLargeAmounts: true,
      });
      await refreshLedger();
      closeOverlay();
      reset();

      if (autoplayReplies && confirmed.tts?.audioUrl) {
        void playUrl(confirmed.tts.audioUrl, "voice-confirmed");
      }

      const count = confirmed.savedCount ?? confirmed.entries?.length ?? included.length;
      toast({
        message: `Saved ${count} item${count > 1 ? "s" : ""} to your family ledger`,
        variant: "success",
        actionLabel: "Undo",
        onAction: () => {
          void undoLastBatch()
            .then((res) => {
              toast({ message: `Removed ${res.count} item(s)`, variant: "info" });
            })
            .catch((err) => {
              toast({
                message: err instanceof Error ? err.message : "Could not undo",
                variant: "error",
              });
            });
        },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.code, err.message);
      } else {
        setError("UNKNOWN", "Failed to save capture");
      }
    } finally {
      actionLockRef.current = false;
      setBusyAction(null);
    }
  }, [
    activeCaptureId,
    autoplayReplies,
    closeOverlay,
    draftItems,
    playUrl,
    refreshLedger,
    reset,
    setError,
    undoLastBatch,
  ]);

  const cancelDrafts = useCallback(async () => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyAction("cancelling");
    try {
      if (activeCaptureId) {
        try {
          await endpoints.cancelCapture(activeCaptureId);
        } catch {
          // Ignore if already expired/cancelled
        }
      }
      closeOverlay();
      reset();
      toast({ message: "Cancelled draft", variant: "info" });
    } finally {
      actionLockRef.current = false;
      setBusyAction(null);
    }
  }, [activeCaptureId, closeOverlay, reset]);

  return {
    busyAction,
    submitVoiceBlob,
    submitTypedText,
    simulateSampleCapture,
    confirmDrafts,
    cancelDrafts,
  };
}
