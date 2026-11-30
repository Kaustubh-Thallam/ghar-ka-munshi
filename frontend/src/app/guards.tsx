import { Navigate, Outlet } from "react-router-dom";
import { LoadingSkeleton } from "@/components/common/LoadingSkeleton";
import { useAuthStore } from "@/hooks/stores/authStore";

export function RequireAuth() {
  const status = useAuthStore((s) => s.status);
  if (status === "loading") {
    return (
      <div className="min-h-screen max-w-content mx-auto px-4 py-6 space-y-5">
        <div className="h-12 rounded-2xl skeleton-shimmer" />
        <LoadingSkeleton variant="card" count={4} />
      </div>
    );
  }
  if (status === "anonymous") {
    return <Navigate to="/welcome" replace />;
  }
  return <Outlet />;
}
