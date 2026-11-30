export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "STT_UNAVAILABLE"
  | "EMPTY_TRANSCRIPT"
  | "LLM_UNAVAILABLE"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "INCOMPLETE_ITEMS"
  | "LARGE_AMOUNT_CONFIRMATION_REQUIRED"
  | "RATE_LIMITED"
  | "UNKNOWN";

export interface FriendlyError {
  title: string;
  message: string;
  retryable: boolean;
  suggestTypeInstead?: boolean;
}

export function getErrorMessage(code: ErrorCode, fallback?: string): FriendlyError {
  const isMissingKey = Boolean(fallback && /key not set|not configured/i.test(fallback));
  switch (code) {
    case "STT_UNAVAILABLE":
    case "EMPTY_TRANSCRIPT":
      return {
        title: isMissingKey ? "Speech API key not set" : "Couldn't catch that clearly",
        message: fallback || "Couldn't catch that. Try again or type it instead.",
        retryable: !isMissingKey,
        suggestTypeInstead: true,
      };
    case "LLM_UNAVAILABLE":
      return {
        title: isMissingKey ? "AI API key not set" : "Thinking service busy",
        message: isMissingKey && fallback ? fallback : "Our clerk is taking a moment. Please tap Retry.",
        retryable: !isMissingKey,
      };
    case "NETWORK_ERROR":
    case "TIMEOUT":
      return {
        title: "Connection took too long",
        message: "Your voice recording is safely kept. Tap Retry to resend without speaking again.",
        retryable: true,
      };
    case "INCOMPLETE_ITEMS":
      return {
        title: "Needs a quick detail",
        message: "Some items are missing an amount or date. Please check the highlighted fields.",
        retryable: false,
      };
    case "LARGE_AMOUNT_CONFIRMATION_REQUIRED":
      return {
        title: "Please confirm large amount",
        message: "Amounts of ₹1,00,000 or more require double confirmation.",
        retryable: false,
      };
    case "RATE_LIMITED":
      return {
        title: "Too many attempts",
        message: "Too many attempts. Please wait a moment before trying again.",
        retryable: true,
      };
    case "UNAUTHENTICATED":
      return {
        title: "Session expired",
        message: "Please sign in with your family PIN to continue.",
        retryable: false,
      };
    default:
      return {
        title: "Something went wrong",
        message: fallback || "Please try again in a moment.",
        retryable: true,
      };
  }
}

