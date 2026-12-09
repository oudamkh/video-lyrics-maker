"use client";

import { useEffect, useRef } from "react";
import { Clapperboard, X } from "lucide-react";
import type { ExportOptions } from "@/lib/export/exporter";
import { snapshotJob } from "@/lib/export/job";
import { enqueue, initQueue } from "@/lib/export/queue";
import { useExportQueue } from "@/store/export-queue-store";
import { useProjectStore } from "@/store/project-store";
import type { AspectKey } from "@/types/style";
import { ExportQueuePanel } from "./ExportQueuePanel";
import { ExportSettings } from "./ExportSettings";

export function ExportDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const jobs = useExportQueue((s) => s.jobs);
  const setMount = useExportQueue((s) => s.setMount);

  // The running job draws its live frames into this element, open or not.
  useEffect(() => {
    setMount(mountRef.current);
    void initQueue();
    return () => setMount(null);
  }, [setMount]);

  const running = jobs.find((j) => j.status === "running");
  const waiting = jobs.filter((j) => j.status === "queued").length;

  // Runs straight from the click so the queue can unlock audio inside the tap (needed on iOS).
  function add(opts: ExportOptions, aspect: AspectKey) {
    const job = snapshotJob(aspect);
    if (!job) return;
    const { meta, audioName } = useProjectStore.getState();
    enqueue(job, opts, meta?.title ?? audioName ?? "Lyric video");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="flex items-center gap-2 rounded-md bg-stage px-4 py-1.5 text-sm font-semibold text-ink hover:brightness-110"
      >
        <Clapperboard aria-hidden className="size-4" />
        {running ? `Exporting ${Math.round(running.progress * 100)}%` : "Export video"}
        {waiting > 0 && <span className="tnum rounded-full bg-ink/20 px-1.5 text-xs">+{waiting}</span>}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="export-title"
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-panel p-5 text-text"
      >
        <div className="mb-4 flex items-center">
          <h2 id="export-title" className="mr-auto text-lg font-semibold">
            Export video
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close"
            className="rounded-md p-2 text-mute hover:bg-raised hover:text-text"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>

        <div className="space-y-5">
          {/* The live export canvas is drawn here while recording. */}
          <div ref={mountRef} className={running ? "" : "hidden"} />
          <ExportQueuePanel />
          <div className="space-y-3">
            {jobs.length > 0 && <h3 className="text-sm font-semibold">New export</h3>}
            <ExportSettings onAdd={add} />
          </div>
        </div>
      </dialog>
    </>
  );
}
