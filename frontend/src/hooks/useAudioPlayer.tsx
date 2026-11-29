import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

interface AudioContextValue {
  isPlaying: boolean;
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
  const demoTimerRef = useRef<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState<0.85 | 1>(1);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    audio.onended = () => {
      setIsPlaying(false);
      setCurrentId(null);
    };
    audio.onerror = () => {
      setIsPlaying(false);
      setCurrentId(null);
    };
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = "";
      if (demoTimerRef.current) window.clearTimeout(demoTimerRef.current);
    };
  }, []);

  const stop = useCallback(() => {
    if (demoTimerRef.current) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentId(null);
  }, []);

  const unlockAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.src = SILENT_WAV;
      const p = audio.play();
      if (p) {
        p.then(() => {
          audio.pause();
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
        // When backend TTS WAV URL is unavailable (e.g. local frontend demo mode),
        // simulate active playback state cleanly without robotic browser speechSynthesis.
        setIsPlaying(true);
        setCurrentId(id);
        demoTimerRef.current = window.setTimeout(() => {
          setIsPlaying(false);
          setCurrentId(null);
        }, 3200);
        return;
      }

      const audio = audioRef.current;
      if (!audio) return;
      audio.src = url;
      audio.playbackRate = playbackRate;
      setCurrentId(id);

      try {
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        if (err instanceof DOMException && err.name === "NotAllowedError") {
          setAutoplayBlocked(true);
        }
        setIsPlaying(false);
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

