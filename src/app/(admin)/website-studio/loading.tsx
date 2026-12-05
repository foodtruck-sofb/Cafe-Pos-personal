export default function WebsiteStudioLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-20 rounded-2xl bg-stone-200/60" />
      <div className="h-10 w-2/3 rounded-xl bg-stone-200/60" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-96 rounded-2xl bg-stone-200/60" />
        <div className="h-96 rounded-2xl bg-stone-200/60" />
      </div>
    </div>
  );
}
