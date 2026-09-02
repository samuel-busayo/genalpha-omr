import { Logo } from "./Logo";

/**
 * Full-screen loading spinner shown during initial app load
 * or route-level lazy loading.
 */
export function PageLoader() {
  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center bg-background z-50"
      role="status"
      aria-label="Loading"
    >
      <Logo className="mb-8" />

      {/* Animated dots */}
      <div className="flex items-center gap-1.5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-2 h-2 rounded-full bg-primary animate-pulse-dot"
            style={{ animationDelay: `${i * 0.16}s` }}
          />
        ))}
      </div>

      <p className="mt-4 text-sm text-muted-foreground font-body">Loading...</p>
    </div>
  );
}

/**
 * Inline section spinner — used inside cards or panels.
 */
export function SectionLoader({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

/**
 * Skeleton placeholder for a stat card.
 */
export function StatCardSkeleton() {
  return (
    <div className="stat-card">
      <div className="skeleton h-3 w-24 rounded" />
      <div className="skeleton h-8 w-16 rounded mt-1" />
      <div className="skeleton h-3 w-32 rounded mt-2" />
    </div>
  );
}

/**
 * Skeleton row for a data table.
 */
export function TableRowSkeleton({ columns = 5 }: { columns?: number }) {
  return (
    <tr>
      {Array.from({ length: columns }).map((_, i) => (
        <td key={i} className="px-4 py-3 border-b border-border">
          <div className="skeleton h-4 rounded" style={{ width: `${60 + (i * 13) % 40}%` }} />
        </td>
      ))}
    </tr>
  );
}
