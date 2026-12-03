import { Skeleton } from "@/components/ui/skeleton";

export default function KitchenLoading() {
  return (
    <div className="min-h-dvh bg-[#111315] p-4 space-y-4" aria-busy="true" aria-label="Loading Kitchen Display">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#1a1d20] px-4 py-3">
        <Skeleton width="11rem" height="1.5rem" className="bg-white/10" />
        <div className="flex gap-2">
          <Skeleton width="6rem" height="2rem" className="rounded-full bg-white/10" />
          <Skeleton width="6rem" height="2rem" className="rounded-full bg-white/10" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-2xl bg-[#1a1d20] p-4 space-y-3">
            <Skeleton width="7rem" height="1.25rem" className="bg-white/10" />
            <Skeleton height="8rem" className="rounded-xl bg-white/10" />
            <Skeleton height="8rem" className="rounded-xl bg-white/10" />
          </div>
        ))}
      </div>
    </div>
  );
}
