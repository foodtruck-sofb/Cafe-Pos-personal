export default function OnlineOrdersLoading() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-6 px-4 py-8 sm:px-6 animate-pulse">
      <div className="h-52 w-full rounded-3xl bg-stone-200/60" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 rounded-2xl bg-stone-200/60" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-56 rounded-2xl bg-stone-200/60" />
        ))}
      </div>
    </div>
  );
}
