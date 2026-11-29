import { createBrowserRouter, Navigate, useSearchParams } from "react-router-dom";
import { AppShell } from "./AppShell";
import { RequireAuth } from "./guards";
import { WelcomePage } from "@/features/onboarding/WelcomePage";
import { HomePage } from "@/features/home/HomePage";
import { AskPage } from "@/features/ask/AskPage";
import { EntriesPage } from "@/features/entries/EntriesPage";
import { SettingsPage } from "@/features/settings/SettingsPage";

function JoinRedirect() {
  const [params] = useSearchParams();
  const code = params.get("code") || "";
  return <Navigate to={`/welcome?tab=join${code ? `&code=${encodeURIComponent(code)}` : ""}`} replace />;
}

export const router = createBrowserRouter([
  {
    path: "/welcome",
    element: <WelcomePage />,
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
          { path: "/", element: <HomePage /> },
          { path: "/ask", element: <AskPage /> },
          { path: "/entries", element: <EntriesPage /> },
          { path: "/settings", element: <SettingsPage /> },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to="/" replace />,
  },
]);

