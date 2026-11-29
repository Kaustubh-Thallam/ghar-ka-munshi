interface LoadingSkeletonProps {
  variant?: "card" | "list" | "text";
  count?: number;
}

export function LoadingSkeleton({ variant = "card", count = 3 }: LoadingSkeletonProps) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) =>
        variant === "text" ? (
          <div key={idx} className="h-4 rounded-full skeleton-shimmer w-3/4" />
        ) : variant === "list" ? (
          <div key={idx} className="h-14 rounded-xl skeleton-shimmer w-full" />
        ) : (
          <div key={idx} className="h-24 rounded-2xl skeleton-shimmer w-full border border-border-muted" />
        ),
      )}
    </div>
  );
}

