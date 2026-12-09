"use client";

import { useEffect } from "react";
import { diagnosticsReport, logError } from "@/lib/diagnostics";

// Next.js 16.3+ passes `retry`; older 16.x passes `reset`. Either re-renders the page.
export default function AppError({
  error,
  retry,
  reset,
}: Readonly<{ error: unknown; retry?: () => void; reset?: () => void }>) {
  useEffect(() => {
    logError("app", error);
  }, [error]);

  const recover = retry ?? reset ?? (() => window.location.reload());

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="text-mute">
        Your project was autosaved in this browser. Try again, and if the page loads, choose Resume to pick up where
        you left off.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => recover()} className="rounded-lg bg-stage px-4 py-2 font-semibold text-ink">
          Try again
        </button>
        <button
          type="button"
          onClick={() => void navigator.clipboard?.writeText(diagnosticsReport())}
          className="rounded-lg border border-line px-4 py-2 hover:bg-raised"
        >
          Copy details
        </button>
      </div>
    </main>
  );
}
