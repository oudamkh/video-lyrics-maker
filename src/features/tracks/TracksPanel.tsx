"use client";

import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { MAX_TRACKS } from "@/lib/tracks";
import { useProjectStore } from "@/store/project-store";

export function TracksPanel() {
  const { tracks, activeTrackId, addTrack, removeTrack, renameTrack, setTrackVisible, setActiveTrack, moveTrack } =
    useProjectStore();
  const icon = "rounded p-1.5 text-mute hover:bg-raised hover:text-text disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div className="space-y-4">
      <p className="text-sm text-mute">
        Each track is its own layer of lyrics with its own timing and style: main lyrics, a translation, credits.
        Tracks lower in the list draw on top.
      </p>

      <ul className="space-y-2">
        {tracks.map((t, i) => {
          const active = t.id === activeTrackId;
          return (
            <li
              key={t.id}
              aria-current={active ? "true" : undefined}
              className={`flex items-center gap-1 rounded-lg border p-1.5 ${active ? "border-stage bg-stage/10" : "border-line"}`}
            >
              <button
                type="button"
                onClick={() => setActiveTrack(t.id)}
                aria-label={`Edit track ${t.name}`}
                aria-pressed={active}
                className={`size-3 shrink-0 rounded-full border ${active ? "border-stage bg-stage" : "border-mute"} mx-2`}
              />
              <input
                value={t.name}
                onChange={(e) => renameTrack(t.id, e.target.value)}
                aria-label={`Name of track ${i + 1}`}
                className="min-w-0 flex-1 bg-transparent px-1 py-1 text-sm"
              />
              <span className="tnum hidden text-xs text-mute sm:inline">{t.lines.length}</span>
              <button type="button" className={icon} onClick={() => setTrackVisible(t.id, !t.visible)} aria-label={t.visible ? `Hide ${t.name}` : `Show ${t.name}`} aria-pressed={!t.visible}>
                {t.visible ? <Eye aria-hidden className="size-4" /> : <EyeOff aria-hidden className="size-4" />}
              </button>
              <button type="button" className={icon} disabled={i === 0} onClick={() => moveTrack(t.id, -1)} aria-label={`Move ${t.name} down the stack`}>
                <ArrowUp aria-hidden className="size-4" />
              </button>
              <button type="button" className={icon} disabled={i === tracks.length - 1} onClick={() => moveTrack(t.id, 1)} aria-label={`Move ${t.name} up the stack`}>
                <ArrowDown aria-hidden className="size-4" />
              </button>
              <button type="button" className={`${icon} hover:!text-red-300`} disabled={tracks.length === 1} onClick={() => removeTrack(t.id)} aria-label={`Delete track ${t.name}`}>
                <Trash2 aria-hidden className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={() => addTrack()}
        disabled={tracks.length >= MAX_TRACKS}
        className="flex items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised disabled:opacity-40"
      >
        <Plus aria-hidden className="size-4" />
        Add track
      </button>
      {tracks.length >= MAX_TRACKS && <p className="text-xs text-mute">Up to {MAX_TRACKS} tracks.</p>}
    </div>
  );
}
