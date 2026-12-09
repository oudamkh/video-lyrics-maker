"use client";

import { discardSession, resumeSession } from "@/lib/project/session";
import { useSessionStore } from "@/store/session-store";

export function ProjectNotices() {
  const { phase, saved, error, busy, crashedBefore } = useSessionStore();

  return (
    <>
      {phase === "prompt" && saved && (
        <div
          role="region"
          aria-label="Resume your last session"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-stage/60 bg-stage/10 px-4 py-3"
        >
          <p className="mr-auto text-sm">
            <span className="font-semibold">{saved.title ?? "Untitled project"}</span> was autosaved{" "}
            {new Date(saved.savedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} with{" "}
            {saved.lineCount} {saved.lineCount === 1 ? "line" : "lines"}.
            {crashedBefore && " The app closed unexpectedly last time, and this is what was saved up to that point."}
            {saved.usedBackup && " The newest autosave was damaged, so this is the one before it."}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void resumeSession()}
            className="rounded-lg bg-stage px-4 py-1.5 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-40"
          >
            Resume
          </button>
          {saved.hasPrevious && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void resumeSession("previous")}
              className="rounded-lg border border-line px-4 py-1.5 text-sm hover:bg-raised disabled:opacity-40"
            >
              Open the earlier autosave
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void discardSession()}
            className="rounded-lg border border-line px-4 py-1.5 text-sm hover:bg-raised disabled:opacity-40"
          >
            Start fresh
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-red-400/40 bg-red-400/10 px-4 py-2 text-sm text-red-200">
          {error}
        </p>
      )}
    </>
  );
}
