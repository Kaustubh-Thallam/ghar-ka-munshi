import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import "@fontsource/noto-sans/latin-400.css";
import "@fontsource/noto-sans/latin-600.css";
import "@fontsource/noto-sans/latin-700.css";
import "@fontsource/noto-sans/devanagari-400.css";
import "@fontsource/playfair-display/latin-600.css";
import "@fontsource/playfair-display/latin-700.css";
import { Providers } from "./app/providers";
import { router } from "./app/router";
import { initPerfObserver } from "./lib/perf";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
);

if (typeof window.requestIdleCallback === "function") {
  window.requestIdleCallback(() => initPerfObserver());
} else {
  globalThis.setTimeout(initPerfObserver, 0);
}
