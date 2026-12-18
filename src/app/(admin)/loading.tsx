export default function AdminRouteLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading module">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-xl bg-line/70" />
          <div className="h-4 w-72 rounded-lg bg-line/50" />
        </div>
        <div className="h-10 w-32 rounded-full bg-line/70" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-3xl bg-surface ring-1 ring-line p-5 space-y-3">
            <div className="h-3 w-24 rounded bg-line/60" />
            <div className="h-7 w-20 rounded-lg bg-line/80" />
          </div>
        ))}
      </div>

      <div className="rounded-3xl bg-surface ring-1 ring-line p-6 space-y-4">
        <div className="h-5 w-40 rounded bg-line/70" />
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="h-12 rounded-2xl bg-canvas/80" />
          ))}
        </div>
      </div>
    </div>
  );
}
