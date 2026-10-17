"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
      <AlertTriangle className="mx-auto size-10 text-red-500" aria-hidden />
      <h1 className="mt-3 text-xl font-semibold">This page couldn&apos;t load</h1>
      <p className="mt-2 text-sm text-muted">
        The error was logged on the server{error.digest ? ` (reference ${error.digest})` : ""}. Your data has not been changed.
      </p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </Card>
  );
}
