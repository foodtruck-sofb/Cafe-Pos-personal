export default function OnlineOrdersLoading() {
  return (
    <div
      className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6 animate-pulse"
      aria-busy="true"
      aria-label="Loading page"
    >
      <div className="space-y-3">
        <div
          className="h-7 w-44 rounded-xl"
          style={{ backgroundColor: "var(--site-border, rgba(120,113,108,0.18))" }}
        />
        <div
          className="h-4 w-72 max-w-full rounded-lg"
          style={{ backgroundColor: "var(--site-border, rgba(120,113,108,0.12))" }}
        />
      </div>

      <div
        className="h-44 sm:h-56 w-full rounded-3xl"
        style={{
          backgroundColor: "var(--site-surface, #ffffff)",
          border: "1px solid var(--site-border, rgba(120,113,108,0.18))",
        }}
      />

      <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-2xl p-3 space-y-3"
            style={{
              backgroundColor: "var(--site-surface, #ffffff)",
              border: "1px solid var(--site-border, rgba(120,113,108,0.18))",
            }}
          >
            <div
              className="aspect-[4/3] w-full rounded-xl"
              style={{ backgroundColor: "var(--site-border, rgba(120,113,108,0.16))" }}
            />
            <div
              className="h-4 w-3/4 rounded-md"
              style={{ backgroundColor: "var(--site-border, rgba(120,113,108,0.18))" }}
            />
            <div className="flex items-center justify-between pt-1">
              <div
                className="h-4 w-14 rounded-md"
                style={{ backgroundColor: "var(--site-border, rgba(120,113,108,0.14))" }}
              />
              <div
                className="h-8 w-16 rounded-full"
                style={{ backgroundColor: "var(--site-border, rgba(120,113,108,0.2))" }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
