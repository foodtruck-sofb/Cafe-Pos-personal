import { Skeleton } from "@/components/ui/skeleton";

export default function AdminLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading module">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton width="12rem" height="1.75rem" />
          <Skeleton width="22rem" height="0.875rem" className="max-w-full" />
        </div>
        <Skeleton width="8.5rem" height="2.5rem" className="rounded-full" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton height="6.25rem" className="rounded-2xl" />
        <Skeleton height="6.25rem" className="rounded-2xl" />
        <Skeleton height="6.25rem" className="rounded-2xl" />
        <Skeleton height="6.25rem" className="rounded-2xl" />
      </div>

      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Skeleton width="14rem" height="2.25rem" className="rounded-full" />
          <Skeleton width="8rem" height="2.25rem" className="rounded-full" />
          <Skeleton width="8rem" height="2.25rem" className="rounded-full" />
        </div>
        <div className="space-y-2 pt-2">
          <Skeleton height="2.75rem" />
          <Skeleton height="2.75rem" />
          <Skeleton height="2.75rem" />
          <Skeleton height="2.75rem" />
          <Skeleton height="2.75rem" />
        </div>
      </div>
    </div>
  );
}
