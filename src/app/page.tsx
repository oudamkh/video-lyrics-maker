"use client";

import { AudioUploader } from "@/features/audio/AudioUploader";
import { TransportControls } from "@/features/audio/TransportControls";
import { Waveform } from "@/features/audio/Waveform";
import { KaraokeSyncPanel } from "@/features/lyrics/KaraokeSyncPanel";
import { LyricsEditor } from "@/features/lyrics/LyricsEditor";
import { ExportDialog } from "@/features/export/ExportDialog";
import { ProjectNotices } from "@/features/project/ProjectNotices";
import { ProjectToolbar } from "@/features/project/ProjectToolbar";
import { SessionManager } from "@/features/project/SessionManager";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { MetricsHud } from "@/features/metrics/MetricsHud";
import { recoverFromAutosave } from "@/lib/project/session";
import { ShortcutsDialog } from "@/features/shortcuts/ShortcutsDialog";
import { useShortcuts } from "@/features/shortcuts/useShortcuts";
import { TrackBar } from "@/features/tracks/TrackBar";
import { TracksPanel } from "@/features/tracks/TracksPanel";
import { TemplatesPanel } from "@/features/templates/TemplatesPanel";
import { Preview } from "@/features/preview/Preview";
import { BackgroundPanel } from "@/features/style/BackgroundPanel";
import { StylePanel } from "@/features/style/StylePanel";
import { Timeline } from "@/features/timeline/Timeline";
import { useProjectStore } from "@/store/project-store";
import type { EditorMode } from "@/types/lyrics";

const TABS: { id: EditorMode; label: string }[] = [
  { id: "edit", label: "Lyrics" },
  { id: "sync", label: "Sync" },
  { id: "style", label: "Style" },
  { id: "background", label: "Backdrop" },
  { id: "templates", label: "Templates" },
  { id: "tracks", label: "Tracks" },
];

export default function Home() {
  const mode = useProjectStore((s) => s.mode);
  const setMode = useProjectStore((s) => s.setMode);
  useShortcuts();

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <SessionManager />
      <ShortcutsDialog />
      <MetricsHud />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <img
              width={220}
              height={43}
              src={"/logo.png"}
              alt="LRC"
          />
          <p className="text-sm text-mute">Add a song, bring in the words, time each line, and style the video.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ProjectToolbar />
          <ErrorBoundary label="export">
            <ExportDialog />
          </ErrorBoundary>
        </div>
      </header>
      <ProjectNotices />

      <main className="grid flex-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <section aria-label="Audio" className="min-w-0 space-y-4">
          <ErrorBoundary label="the preview" onRecover={recoverFromAutosave}>
            <Preview />
          </ErrorBoundary>
          <AudioUploader />
          <Waveform />
          <TransportControls />
        </section>

        <section aria-label="Editor" className="min-w-0 space-y-4 self-start rounded-xl border border-line bg-panel/60 p-4">
          <TrackBar />
          <div role="tablist" aria-label="Editor panels" className="grid grid-cols-3 gap-1 rounded-lg bg-ink p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={mode === t.id}
                aria-controls={`panel-${t.id}`}
                type="button"
                onClick={() => setMode(t.id)}
                className={`rounded-md px-2 py-1.5 text-sm font-medium ${
                  mode === t.id ? "bg-raised text-text" : "text-mute hover:text-text"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <ErrorBoundary label="this panel" onRecover={recoverFromAutosave}>
          <div role="tabpanel" id={`panel-${mode}`} aria-labelledby={`tab-${mode}`}>
            {mode === "edit" && <LyricsEditor />}
            {mode === "sync" && <KaraokeSyncPanel />}
            {mode === "style" && <StylePanel />}
            {mode === "background" && <BackgroundPanel />}
            {mode === "templates" && <TemplatesPanel />}
            {mode === "tracks" && <TracksPanel />}
          </div>
          </ErrorBoundary>
        </section>

        <div className="min-w-0 lg:col-span-2">
          <ErrorBoundary label="the timeline" onRecover={recoverFromAutosave}>
            <Timeline />
          </ErrorBoundary>
        </div>
      </main>
      <footer className="border-t border-stage/60">
        <div className="mx-auto max-w-7xl px-4 py-6">
          <div className="flex flex-col gap-2 text-center md:flex-row md:items-center md:justify-between md:text-left">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              © {new Date().getFullYear()} Lyrics Video Studio. All rights reserved.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400 md:justify-end">
              <span>Version: {process.env.APP_VERSION}</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
