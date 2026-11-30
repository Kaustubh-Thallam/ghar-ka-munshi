export interface WebVitalsSnapshot {
  ttfbMs?: number;
  fcpMs?: number;
  lcpMs?: number;
  cls?: number;
  inpMs?: number;
}

declare global {
  interface Window {
    __GKM_VITALS__?: WebVitalsSnapshot;
  }
}

export function initPerfObserver(): void {
  if (typeof window === "undefined" || typeof PerformanceObserver === "undefined") return;
  const vitals: WebVitalsSnapshot = {};
  window.__GKM_VITALS__ = vitals;

  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (nav) {
    vitals.ttfbMs = Math.round(nav.responseStart - nav.requestStart);
  }

  try {
    const paintObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name === "first-contentful-paint") {
          vitals.fcpMs = Math.round(entry.startTime);
        }
      }
    });
    paintObs.observe({ type: "paint", buffered: true });
  } catch {
    // Unsupported browser metric
  }

  try {
    const lcpObs = new PerformanceObserver((list) => {
      const last = list.getEntries().at(-1);
      if (last) vitals.lcpMs = Math.round(last.startTime);
    });
    lcpObs.observe({ type: "largest-contentful-paint", buffered: true });
  } catch {
    // Unsupported
  }

  try {
    let clsTotal = 0;
    const clsObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
        if (!entry.hadRecentInput && typeof entry.value === "number") {
          clsTotal += entry.value;
          vitals.cls = Number(clsTotal.toFixed(4));
        }
      }
    });
    clsObs.observe({ type: "layout-shift", buffered: true });
  } catch {
    // Unsupported
  }

  try {
    const inpObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.duration > (vitals.inpMs ?? 0)) {
          vitals.inpMs = Math.round(entry.duration);
        }
      }
    });
    inpObs.observe({ type: "event", buffered: true });
  } catch {
    // Unsupported
  }
}
