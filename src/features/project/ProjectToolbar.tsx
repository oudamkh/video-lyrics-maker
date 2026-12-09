"use client";

import { useRef, useState } from "react";
import { FilePlus2, FolderOpen, Keyboard, Save } from "lucide-react";
import { UndoRedo } from "./UndoRedo";
import { useUiStore } from "@/store/ui-store";
import { newProject, openProjectFile, saveProjectFile } from "@/lib/project/session";
import { useSessionStore } from "@/store/session-store";

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function ProjectToolbar() {
  const { status, lastSavedAt, busy } = useSessionStore();
  const [confirming, setConfirming] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const btn =
    "flex items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised disabled:opacity-40";

  const statusText =
    status === "saving"
      ? "Saving…"
      : status === "saved" && lastSavedAt
        ? `Autosaved ${time(lastSavedAt)}`
        : status === "error"
          ? "Autosave failed: browser storage is unavailable or full"
          : "";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <p aria-live="polite" className={`mr-2 text-sm ${status === "error" ? "text-red-300" : "text-mute"}`}>
        {statusText}
      </p>

      <UndoRedo />
      <button
        type="button"
        onClick={() => useUiStore.getState().setShortcutsOpen(true)}
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts (?)"
        className="grid size-9 place-items-center rounded-md border border-line hover:bg-raised"
      >
        <Keyboard aria-hidden className="size-4" />
      </button>

      {confirming ? (
        <span className="flex items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm">
          Discard this project?
          <button
            type="button"
            className="font-semibold text-red-300 hover:underline"
            onClick={() => {
              setConfirming(false);
              void newProject();
            }}
          >
            Discard
          </button>
          <button type="button" className="text-mute hover:text-text" onClick={() => setConfirming(false)}>
            Keep
          </button>
        </span>
      ) : (
        <button type="button" className={btn} onClick={() => setConfirming(true)} disabled={busy}>
          <FilePlus2 aria-hidden className="size-4" />
          New
        </button>
      )}

      <button type="button" className={btn} onClick={() => fileRef.current?.click()} disabled={busy}>
        <FolderOpen aria-hidden className="size-4" />
        Open
      </button>
      <input
        ref={fileRef}
        type="file"
        accept=".lvs,application/zip"
        className="sr-only"
        aria-label="Project file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void openProjectFile(f);
          e.target.value = "";
        }}
      />

      <button type="button" className={btn} onClick={() => void saveProjectFile()} disabled={busy}>
        <Save aria-hidden className="size-4" />
        Save to file
      </button>
    </div>
  );
}
