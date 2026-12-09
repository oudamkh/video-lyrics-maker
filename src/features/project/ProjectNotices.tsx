"use client";

import { dismissNotice, discardSession, downloadDamagedBackup, resumeSession, takeOverSession } from "@/lib/project/session";
import { useSessionStore } from "@/store/session-store";

const when = (ms: number) => new Date(ms).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const primary = "rounded-lg bg-stage px-4 py-1.5 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-40";
const secondary = "rounded-lg border border-line px-4 py-1.5 text-sm hover:bg-raised disabled:opacity-40";
const box = "flex flex-wrap items-center gap-3 rounded-xl border border-stage/60 bg-stage/10 px-4 py-3";

export function ProjectNotices() {
  const { phase, saved, error, busy, role, crashed, notice, damaged } = useSessionStore();

  return (
    <>
      {role === "secondary" && (
        <div role="region" aria-label="Another tab is open" className={box}>
          <p className="mr-auto text-sm">
            Lyrics Video Studio is open in another tab. Autosave is off here so the two tabs don't overwrite each
            other's work.
          </p>
          <button type="button" className={secondary} onClick={() => void takeOverSession()}>
            Use this tab instead
          </button>
        </div>
      )}

      {phase === "prompt" && saved && (
        <div role="region" aria-label="Resume your last session" className={box}>
          <p className="mr-auto text-sm">
            {crashed && <span className="font-semibold">The app didn't close properly last time. </span>}
            <span className="font-semibold">{saved.title ?? "Untitled project"}</span>{" "}
            {crashed ? "was recovered from the autosave of " : "was autosaved "}
            {when(saved.savedAt)} with {saved.lineCount} {saved.lineCount === 1 ? "line" : "lines"}.
          </p>
          <button type="button" disabled={busy} onClick={() => void resumeSession()} className={primary}>
            {crashed ? "Restore" : "Resume"}
          </button>
          <button type="button" disabled={busy} onClick={() => void discardSession()} className={secondary}>
            Start fresh
          </button>
        </div>
      )}

      {notice && (
        <div role="status" className={box}>
          <p className="mr-auto text-sm">{notice}</p>
          {damaged && (
            <button type="button" className={secondary} onClick={() => void downloadDamagedBackup()}>
              Download the copy
            </button>
          )}
          <button type="button" className={secondary} onClick={dismissNotice}>
            Dismiss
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
