import { create } from "zustand";
import type { DraftItem, HouseholdEntry, TtsAsset } from "@/types/domain";
import type { ErrorCode } from "@/api/errors";

export type VoicePhase =
  | "idle"
  | "recording"
  | "uploading"
  | "processing"
  | "review"
  | "answer"
  | "done"
  | "error";

export type VoiceMode = "auto" | "capture" | "ask";

interface VoiceState {
  isOpen: boolean;
  mode: VoiceMode;
  phase: VoicePhase;
  activeCaptureId: string | null;
  transcript: string;
  detectedLanguage: string;
  readBackText: string;
  tts: TtsAsset | null;
  draftItems: DraftItem[];
  answerText: string;
  citedEntries: HouseholdEntry[];
  pendingAudioBlob: Blob | null;
  lastTypedText: string;
  errorCode: ErrorCode | null;
  errorMessage: string | null;
  openOverlay: (mode?: VoiceMode, initialPhase?: VoicePhase) => void;
  closeOverlay: () => void;
  setPhase: (phase: VoicePhase) => void;
  setPendingAudioBlob: (blob: Blob | null) => void;
  setLastTypedText: (text: string) => void;
  setReviewData: (data: {
    captureId: string;
    transcript: string;
    detectedLanguage: string;
    readBackText: string;
    tts: TtsAsset | null;
    draftItems: DraftItem[];
  }) => void;
  setAnswerData: (data: {
    transcript: string;
    answerText: string;
    citedEntries: HouseholdEntry[];
    tts: TtsAsset | null;
  }) => void;
  toggleDraftItem: (id: string) => void;
  updateDraftItem: (id: string, patch: Partial<DraftItem>) => void;
  setError: (code: ErrorCode, message?: string) => void;
  reset: () => void;
}

export const useVoiceStore = create<VoiceState>((set) => ({
  isOpen: false,
  mode: "auto",
  phase: "idle",
  activeCaptureId: null,
  transcript: "",
  detectedLanguage: "hi-IN",
  readBackText: "",
  tts: null,
  draftItems: [],
  answerText: "",
  citedEntries: [],
  pendingAudioBlob: null,
  lastTypedText: "",
  errorCode: null,
  errorMessage: null,

  openOverlay: (mode = "auto", initialPhase = "recording") =>
    set({
      isOpen: true,
      mode,
      phase: initialPhase,
      activeCaptureId: null,
      pendingAudioBlob: null,
      errorCode: null,
      errorMessage: null,
    }),

  closeOverlay: () =>
    set({
      isOpen: false,
      phase: "idle",
      activeCaptureId: null,
      pendingAudioBlob: null,
      errorCode: null,
      errorMessage: null,
    }),

  setPhase: (phase) => set({ phase }),

  setPendingAudioBlob: (pendingAudioBlob) => set({ pendingAudioBlob }),

  setLastTypedText: (lastTypedText) => set({ lastTypedText }),

  setReviewData: (data) =>
    set({
      phase: "review",
      activeCaptureId: data.captureId,
      transcript: data.transcript,
      detectedLanguage: data.detectedLanguage,
      readBackText: data.readBackText,
      tts: data.tts,
      draftItems: data.draftItems,
      pendingAudioBlob: null,
      lastTypedText: "",
      errorCode: null,
      errorMessage: null,
    }),

  setAnswerData: (data) =>
    set({
      phase: "answer",
      transcript: data.transcript,
      answerText: data.answerText,
      citedEntries: data.citedEntries,
      tts: data.tts,
      pendingAudioBlob: null,
      lastTypedText: "",
      errorCode: null,
      errorMessage: null,
    }),

  toggleDraftItem: (id) =>
    set((state) => ({
      draftItems: state.draftItems.map((item) =>
        item.id === id ? { ...item, included: !item.included } : item,
      ),
    })),

  updateDraftItem: (id, patch) =>
    set((state) => ({
      draftItems: state.draftItems.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    })),

  setError: (errorCode, errorMessage) =>
    set({
      phase: "error",
      errorCode,
      errorMessage: errorMessage ?? null,
    }),

  reset: () =>
    set({
      phase: "idle",
      activeCaptureId: null,
      transcript: "",
      readBackText: "",
      tts: null,
      draftItems: [],
      answerText: "",
      citedEntries: [],
      pendingAudioBlob: null,
      errorCode: null,
      errorMessage: null,
    }),
}));

