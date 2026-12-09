"use client";

import { Redo2, Undo2 } from "lucide-react";
import { redo, undo, useHistoryStore } from "@/lib/history";

export function UndoRedo() {
  const canUndo = useHistoryStore((s) => s.past.length > 0);
  const canRedo = useHistoryStore((s) => s.future.length > 0);
  const btn = "grid size-9 place-items-center rounded-md border border-line hover:bg-raised disabled:opacity-35 disabled:hover:bg-transparent";
  return (
    <div className="flex gap-1" role="group" aria-label="History">
      <button type="button" className={btn} onClick={() => void undo()} disabled={!canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
        <Undo2 aria-hidden className="size-4" />
      </button>
      <button type="button" className={btn} onClick={() => void redo()} disabled={!canRedo} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
        <Redo2 aria-hidden className="size-4" />
      </button>
    </div>
  );
}
