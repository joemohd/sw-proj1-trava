import { SkeletonBlock, SkeletonLine } from "@/components/ui";
import { cn } from "@/lib/cn";

/** Server-safe skeleton shown while the dynamic payment route streams in. */
export function PaymentPageFallback({ label, narrow = false }: { label: string; narrow?: boolean }) {
  return (
    <div
      className={cn("app-container pay-page", narrow && "pay-page-narrow")}
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      <div className="pay-header">
        <SkeletonLine variant="short" />
        <SkeletonLine variant="title" />
      </div>
      <SkeletonBlock className="pay-skeleton-policies" />
    </div>
  );
}
