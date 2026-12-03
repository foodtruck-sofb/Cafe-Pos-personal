import { Skeleton } from "@/components/ui/skeleton";

export default function PosLoading() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas p-4 gap-4" aria-busy="true" aria-label="Loading POS">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
        <Skeleton width="10rem" height="1.5rem" />
        <div className="flex gap-2">
          <Skeleton width="6rem" height="2rem" className="rounded-full" />
          <Skeleton width="6rem" height="2rem" className="rounded-full" />
        </div>
      </div>

      <div className="grid flex-1 gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <div className="flex gap-2 overflow-hidden">
            <Skeleton width="5.5rem" height="2.25rem" className="rounded-full" />
            <Skeleton width="6.5rem" height="2.25rem" className="rounded-full" />
            <Skeleton width="5.5rem" height="2.25rem" className="rounded-full" />
            <Skeleton width="7rem" height="2.25rem" className="rounded-full" />
          </div>
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} height="7.5rem" className="rounded-2xl" />
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <Skeleton width="8rem" height="1.25rem" />
          <Skeleton height="3rem" />
          <Skeleton height="3rem" />
          <Skeleton height="3rem" />
          <div className="pt-4">
            <Skeleton height="2.75rem" className="rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
