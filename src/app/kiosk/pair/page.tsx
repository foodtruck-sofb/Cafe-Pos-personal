import { PairForm } from "./pair-form";

export const metadata = { title: "Pair this device" };

export default function PairPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-brand-800 px-4">
      <div className="w-full max-w-md rounded-2xl bg-surface p-8 shadow-2xl">
        <h1 className="text-2xl font-semibold">Pair this screen</h1>
        <p className="mt-1 mb-6 text-sm text-muted">
          In the admin app, open Devices &amp; Printers, create a kiosk or kitchen display, and press “Get pairing code”. Codes expire after 15 minutes.
        </p>
        <PairForm />
      </div>
    </main>
  );
}
