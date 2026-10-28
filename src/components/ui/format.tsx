"use client";

import { createContext, useContext, type ReactNode } from "react";

type Fmt = { locale: string; timeZone: string };

// Fixed defaults so server and browser render identical text (no hydration mismatch) even outside a provider.
const FormatContext = createContext<Fmt>({ locale: "en-IN", timeZone: "Asia/Kolkata" });

export function FormatProvider({ locale, timeZone, children }: Fmt & { children: ReactNode }) {
  return <FormatContext.Provider value={{ locale, timeZone }}>{children}</FormatContext.Provider>;
}

/** Dates and numbers in the business locale and time zone, never the device's. */
export function useFmt() {
  const { locale, timeZone } = useContext(FormatContext);
  const d = (v: Date | string | number) => new Date(v);
  return {
    date: (v: Date | string | number) => d(v).toLocaleDateString(locale, { timeZone }),
    time: (v: Date | string | number) => d(v).toLocaleTimeString(locale, { timeZone, hour: "2-digit", minute: "2-digit" }),
    dateTime: (v: Date | string | number) => d(v).toLocaleString(locale, { timeZone, dateStyle: "medium", timeStyle: "short" }),
    num: (v: number) => v.toLocaleString(locale),
  };
}
