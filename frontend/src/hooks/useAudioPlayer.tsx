import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "@/components/ui/Toast";

interface AudioContextValue {
  isPlaying: boolean;
  isLoading: boolean;
  currentId: string | null;
  playbackRate: 0.85 | 1;
  autoplayBlocked: boolean;
  unlockAudio: () => void;
  playUrl: (url: string | null | undefined, id?: string) => Promise<void>;
  stop: () => void;
  toggleRate: () => void;
}

const AudioPlayerContext = createContext<AudioContextValue | null>(null);

// Tiny valid silent WAV base64 for iOS Safari / mobile Chrome autoplay unlock
const SILENT_WAV =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

export function AudioProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playSeqRef = useRef(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState<0.85 | 1>(1);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    audio.onplaying = () => {
      setIsLoading(false);
      setIsPlaying(true);
    };
    audio.onended = () => {
      setIsLoading(false);
      setIsPlaying(false);
      setCurrentId(null);
    };
    audio.onerror = () => {
      if (!audio.getAttribute("src")) return;
      setIsLoading(false);
      setIsPlaying(false);
      setCurrentId(null);
      toast({ message: "Could not load voice audio. Please try again.", variant: "error" });
    };
    audioRef.current = audio;

    return () => {
      playSeqRef.current += 1;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  }, []);

  const stop = useCallback(() => {
    playSeqRef.current += 1;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    setIsLoading(false);
    setIsPlaying(false);
    setCurrentId(null);
  }, []);

  const unlockAudio = useCallback(() => {
    // Use an ephemeral element so unlocking autoplay never pauses or interrupts active playback
    try {
      const unlocker = new Audio(SILENT_WAV);
      unlocker.volume = 0;
      const p = unlocker.play();
      if (p) {
        p.then(() => {
          unlocker.pause();
          unlocker.removeAttribute("src");
          setAutoplayBlocked(false);
        }).catch(() => {
          // Ignore unlock failure before interaction
        });
      }
    } catch {
      // Ignore
    }
  }, []);

  const playUrl = useCallback(
    async (url: string | null | undefined, id = "default") => {
      stop();
      setAutoplayBlocked(false);

      if (!url) {
        return;
      }

      const audio = audioRef.current;
      if (!audio) return;
      const seq = ++playSeqRef.current;
      setCurrentId(id);
      setIsLoading(true);
      audio.src = url;
      audio.playbackRate = playbackRate;
      audio.load();

      try {
        await audio.play();
        if (seq !== playSeqRef.current) return;
        setIsLoading(false);
        setIsPlaying(true);
      } catch (err) {
        if (seq !== playSeqRef.current) return;
        setIsLoading(false);
        setIsPlaying(false);
        setCurrentId(null);
        if (err instanceof DOMException && err.name === "NotAllowedError") {
          setAutoplayBlocked(true);
          toast({ message: "Tap Listen to play voice audio.", variant: "info" });
        } else if (!(err instanceof DOMException && err.name === "AbortError")) {
          toast({ message: "Could not play voice audio. Please try again.", variant: "error" });
        }
      }
    },
    [playbackRate, stop],
  );

  const toggleRate = useCallback(() => {
    setPlaybackRate((prev) => {
      const next = prev === 1 ? 0.85 : 1;
      if (audioRef.current) {
        audioRef.current.playbackRate = next;
      }
      return next;
    });
  }, []);

  return (
    <AudioPlayerContext.Provider
      value={{
        isPlaying,
        isLoading,
        currentId,
        playbackRate,
        autoplayBlocked,
        unlockAudio,
        playUrl,
        stop,
        toggleRate,
      }}
    >
      {children}
    </AudioPlayerContext.Provider>
  );
}

export function useAudioPlayer() {
  const ctx = useContext(AudioPlayerContext);
  if (!ctx) {
    throw new Error("useAudioPlayer must be used within AudioProvider");
  }
  return ctx;
}

