export function getPublicAppOrigin(): string {
  const configured = import.meta.env.VITE_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;

  return typeof window !== "undefined" ? window.location.origin : "";
}
