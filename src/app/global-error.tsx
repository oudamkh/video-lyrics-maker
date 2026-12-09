"use client";

import { useEffect } from "react";
import { logError } from "@/lib/diagnostics";

// Replaces the root layout when it fails, so it brings its own <html>, <body> and styles.
export default function GlobalError({
  error,
  retry,
  reset,
}: Readonly<{ error: unknown; retry?: () => void; reset?: () => void }>) {
  useEffect(() => {
    logError("global", error);
  }, [error]);

  const recover = retry ?? reset ?? (() => window.location.reload());

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#14131a", color: "#ece9f7", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ maxWidth: 480, padding: 24 }}>
          <h1 style={{ fontSize: 24, margin: "0 0 12px" }}>Something went wrong</h1>
          <p style={{ color: "#9a97b4", margin: "0 0 16px" }}>
            Your project was autosaved in this browser. Reload to pick up where you left off.
          </p>
          <button
            type="button"
            onClick={() => recover()}
            style={{ background: "#f2b84b", color: "#14131a", border: 0, borderRadius: 8, padding: "10px 16px", fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
