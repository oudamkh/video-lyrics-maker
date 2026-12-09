"use client";

import { Plus } from "lucide-react";
import { MAX_TRACKS } from "@/lib/tracks";
import { useProjectStore } from "@/store/project-store";

/** Always-visible switch for which track the Lyrics, Sync and Style panels edit. */
export function TrackBar() {
  const { tracks, activeTrackId, setActiveTrack, addTrack } = useProjectStore();
  if (tracks.length === 1 && tracks[0].lines.length === 0) return null;
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="track-select" className="text-sm text-mute">
        Track
      </label>
      <select
        id="track-select"
        value={activeTrackId}
        onChange={(e) => setActiveTrack(e.target.value)}
        className="min-w-0 flex-1 rounded-md border border-line bg-raised px-2 py-1.5 text-sm"
      >
        {tracks.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => addTrack()}
        disabled={tracks.length >= MAX_TRACKS}
        aria-label="Add track"
        className="grid size-8 place-items-center rounded-md border border-line hover:bg-raised disabled:opacity-40"
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}
