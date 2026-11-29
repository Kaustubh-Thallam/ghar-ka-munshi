import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "@/hooks/stores/authStore";

export function RequireAuth() {
  const status = useAuthStore((s) => s.status);
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-50 text-deep-brown-700 text-sm font-medium">
        Loading your family ledger...
      </div>
    );
  }
  if (status === "anonymous") {
    return <Navigate to="/welcome" replace />;
  }
  return <Outlet />;
}
