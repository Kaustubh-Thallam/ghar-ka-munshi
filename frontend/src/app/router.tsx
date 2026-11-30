import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, useSearchParams } from "react-router-dom";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { AppShell } from "./AppShell";
import { RequireAuth } from "./guards";

const WelcomePage = lazy(() =>
  import("@/features/onboarding/WelcomePage").then((m) => ({ default: m.WelcomePage })),
);
const HomePage = lazy(() =>
  import("@/features/home/HomePage").then((m) => ({ default: m.HomePage })),
);
const AskPage = lazy(() =>
  import("@/features/ask/AskPage").then((m) => ({ default: m.AskPage })),
);
const EntriesPage = lazy(() =>
  import("@/features/entries/EntriesPage").then((m) => ({ default: m.EntriesPage })),
);
const SettingsPage = lazy(() =>
  import("@/features/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);

function RouteFallback() {
  return (
    <div className="max-w-content mx-auto px-4 py-6">
      <LoadingSkeleton variant="card" count={3} />
    </div>
  );
}

function JoinRedirect() {
  const [params] = useSearchParams();
  const code = params.get("code") || "";
  return <Navigate to={`/welcome?tab=join${code ? `&code=${encodeURIComponent(code)}` : ""}`} replace />;
}

export const router = createBrowserRouter([
  {
    path: "/welcome",
    element: (
      <Suspense fallback={<RouteFallback />}>
        <WelcomePage />
      </Suspense>
    ),
  },
  {
    path: "/join",
    element: <JoinRedirect />,
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          {
            path: "/",
            element: (
              <Suspense fallback={<RouteFallback />}>
                <HomePage />
              </Suspense>
            ),
          },
          {
            path: "/ask",
            element: (
              <Suspense fallback={<RouteFallback />}>
                <AskPage />
              </Suspense>
            ),
          },
          {
            path: "/entries",
            element: (
              <Suspense fallback={<RouteFallback />}>
                <EntriesPage />
              </Suspense>
            ),
          },
          {
            path: "/settings",
            element: (
              <Suspense fallback={<RouteFallback />}>
                <SettingsPage />
              </Suspense>
            ),
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to="/" replace />,
  },
]);
