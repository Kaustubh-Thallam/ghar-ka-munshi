import { useRef } from "react";
import { Mic, Square } from "lucide-react";
import { usePrefsStore } from "@/hooks/stores/prefsStore";

interface MicButtonProps {
  size?: "hero" | "nav" | "page";
  active?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

export function MicButton({
  size = "hero",
  active = false,
  onClick,
  ariaLabel = "Speak to Ghar Ka Munshi",
}: MicButtonProps) {
  const holdToTalk = usePrefsStore((s) => s.holdToTalk);
  const pointerTriggeredRef = useRef(false);

  const dimensions =
    size === "hero"
      ? "w-[100px] h-[100px]"
      : size === "page"
        ? "w-20 h-20"
        : "w-[64px] h-[64px]";

  const iconSize = size === "hero" ? "w-10 h-10" : size === "page" ? "w-8 h-8" : "w-7 h-7";

  return (
    <div className="relative inline-flex items-center justify-center">
      {/* Warm outer ripple ring */}
      <span
        aria-hidden="true"
        className={`absolute inset-0 rounded-full pointer-events-none ${
          active
            ? "bg-red-500/25 animate-mic-ripple"
            : "border-2 border-saffron-400/45 animate-pulse-saffron"
        }`}
      />
      {size === "hero" && !active && (
        <span
          aria-hidden="true"
          className="absolute -inset-2 rounded-full border border-amber-400/35 pointer-events-none"
        />
      )}
      <button
        type="button"
        onPointerDown={(e) => {
          if (!holdToTalk || active) return;
          if (e.pointerType === "mouse" && e.button !== 0) return;
          pointerTriggeredRef.current = true;
          onClick?.();
        }}
        onClick={() => {
          if (pointerTriggeredRef.current) {
            pointerTriggeredRef.current = false;
            return;
          }
          onClick?.();
        }}
        aria-label={ariaLabel}
        className={`relative z-10 ${dimensions} rounded-full flex items-center justify-center text-white transition-all duration-200 hover:scale-105 active:scale-95 ${
          holdToTalk ? "touch-none select-none" : ""
        } ${
          active
            ? "bg-gradient-to-br from-red-500 to-rose-600 shadow-mic-active"
            : "bg-gradient-saffron shadow-mic border-2 border-white/40"
        }`}
      >
        {active ? (
          <Square className="w-7 h-7 fill-white" />
        ) : (
          <Mic className={iconSize} />
        )}
      </button>
    </div>
  );
}
