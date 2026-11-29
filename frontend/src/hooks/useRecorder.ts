import { useCallback, useEffect, useRef, useState } from "react";
import { getSupportedMimeType } from "@/lib/mime";

const MAX_DURATION_SEC = 30;
const MIN_DURATION_MS = 600;
const SILENCE_RMS_THRESHOLD = 0.02;
const SILENCE_AUTO_STOP_MS = 2500;

interface UseRecorderOptions {
  onRecordingComplete?: (blob: Blob, durationMs: number) => void;
  onTooShort?: () => void;
  autoStopOnSilence?: boolean;
}

export function useRecorder(options: UseRecorderOptions = {}) {
  const { onRecordingComplete, onTooShort, autoStopOnSilence = true } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [rmsLevel, setRmsLevel] = useState(0);
  const [micSupported, setMicSupported] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const speechDetectedRef = useRef<boolean>(false);
  const silenceStartedAtRef = useRef<number | null>(null);
  const cancelledRef = useRef<boolean>(false);

  const cleanupMedia = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setIsRecording(false);
    setRmsLevel(0);
  }, []);

  const stopRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    } else {
      cleanupMedia();
    }
  }, [cleanupMedia]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    } else {
      cleanupMedia();
    }
  }, [cleanupMedia]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && isRecording) {
        cancelRecording();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      cleanupMedia();
    };
  }, [cancelRecording, cleanupMedia, isRecording]);

  const startRecording = useCallback(async () => {
    const mimeType = getSupportedMimeType();
    if (!navigator.mediaDevices?.getUserMedia || !mimeType) {
      setMicSupported(false);
      return false;
    }

    cancelledRef.current = false;
    chunksRef.current = [];
    speechDetectedRef.current = false;
    silenceStartedAtRef.current = null;
    setPermissionDenied(false);
    setElapsedSec(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 32000,
      });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const durationMs = Date.now() - startedAtRef.current;
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const wasCancelled = cancelledRef.current;
        cleanupMedia();

        if (wasCancelled) return;
        if (durationMs < MIN_DURATION_MS) {
          onTooShort?.();
          return;
        }
        onRecordingComplete?.(blob, durationMs);
      };

      // Setup RMS metering for waveform & silence auto-stop
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const buffer = new Uint8Array(analyser.frequencyBinCount);
        const sampleRms = () => {
          analyser.getByteTimeDomainData(buffer);
          let sumSq = 0;
          for (let i = 0; i < buffer.length; i++) {
            const norm = (buffer[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / buffer.length);
          setRmsLevel(Math.min(1, rms * 4));

          if (rms >= SILENCE_RMS_THRESHOLD) {
            speechDetectedRef.current = true;
            silenceStartedAtRef.current = null;
          } else if (autoStopOnSilence && speechDetectedRef.current) {
            if (!silenceStartedAtRef.current) {
              silenceStartedAtRef.current = Date.now();
            } else if (Date.now() - silenceStartedAtRef.current >= SILENCE_AUTO_STOP_MS) {
              stopRecording();
              return;
            }
          }

          if (mediaRecorderRef.current?.state === "recording") {
            rafRef.current = requestAnimationFrame(sampleRms);
          }
        };
        rafRef.current = requestAnimationFrame(sampleRms);
      }

      startedAtRef.current = Date.now();
      recorder.start(250);
      setIsRecording(true);
      navigator.vibrate?.(30);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setElapsedSec(secs);
        if (secs >= MAX_DURATION_SEC) {
          stopRecording();
        }
      }, 250);

      return true;
    } catch {
      setPermissionDenied(true);
      cleanupMedia();
      return false;
    }
  }, [autoStopOnSilence, cleanupMedia, onRecordingComplete, onTooShort, stopRecording]);

  return {
    isRecording,
    elapsedSec,
    countdownSec: elapsedSec >= 27 ? MAX_DURATION_SEC - elapsedSec : null,
    rmsLevel,
    micSupported,
    permissionDenied,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}

