"use client";

import { useEffect } from "react";

export function PrintOnLoad({ auto }: { auto: boolean }) {
  useEffect(() => {
    const btn = document.getElementById("print-btn");
    const print = () => window.print();
    btn?.addEventListener("click", print);
    const t = auto ? setTimeout(print, 300) : undefined;
    return () => {
      clearTimeout(t);
      btn?.removeEventListener("click", print);
    };
  }, [auto]);
  return null;
}
