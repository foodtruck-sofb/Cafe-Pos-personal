export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="theme-vault grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <section className="relative hidden overflow-hidden m-3 rounded-[2rem] bg-[#151515] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-lime-300 font-bold text-[#151515]">FT</div>
          <span className="text-lg font-semibold">Food Truck Manager</span>
        </div>
        <div className="max-w-md">
          <p className="text-3xl leading-tight font-semibold">Run the whole truck from one place.</p>
          <p className="mt-4 text-white/65">
            Orders from the counter, kiosk and QR codes. Kitchen display, recipe costing, stock, channel pricing, cash
            closing and real profit — all on one ledger.
          </p>
        </div>
        <p className="text-sm text-white/45">Your data stays in your own database.</p>
        <div aria-hidden className="absolute -right-24 -bottom-24 size-96 rounded-full bg-lime-300/20 blur-3xl ft-float" />
      </section>
      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
