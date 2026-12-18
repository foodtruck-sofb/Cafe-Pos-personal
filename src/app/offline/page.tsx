"use client";

import Link from "next/link";
import { Flame, RefreshCw, WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#101010] px-6 py-12 text-center text-[#F2E8D8]">
      <div className="mb-6 grid size-20 place-items-center rounded-3xl border border-white/10 bg-[#1B1917] shadow-xl">
        <Flame className="size-10 text-[#F36A18]" />
      </div>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">
        <WifiOff className="size-3.5" /> Offline Mode
      </span>
      <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight">
        You&apos;re Currently Offline
      </h1>
      <p className="mt-2 max-w-md text-sm text-[#F2E8D8]/70">
        It looks like your internet connection dropped. Reconnect to browse live menu availability, place your order, or track active deliveries.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-2 rounded-full bg-[#F36A18] px-5 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
        >
          <RefreshCw className="size-4" />
          Try Again
        </button>
        <Link
          href="/onlineorders"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#1B1917] px-5 py-2.5 text-sm font-bold text-[#F2E8D8] hover:bg-white/10"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}
