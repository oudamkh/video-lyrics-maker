"use client";

import { useProjectStore } from "@/store/project-store";
import { useTimelineStore } from "@/store/timeline-store";

export function SelectedLineEditor() {
  const selectedId = useTimelineStore((s) => s.selectedId);
  const line = useProjectStore((s) => s.lines.find((l) => l.id === selectedId));
  const updateText = useProjectStore((s) => s.updateText);
  const setLineTimes = useProjectStore((s) => s.setLineTimes);

  if (!line || line.start === null || line.end === null) {
    return <p className="text-sm text-mute">Select a block to edit its text and exact timing.</p>;
  }
  const { start, end } = line;
  const num = "tnum w-24 rounded-md border border-line bg-ink px-2 py-1 text-sm";

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-48 flex-1 text-sm">
        <span className="mb-1 block text-mute">Text</span>
        <input
          value={line.text}
          onChange={(e) => updateText(line.id, e.target.value)}
          className="w-full rounded-md border border-line bg-ink px-2 py-1"
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-mute">Start (s)</span>
        <input
          type="number"
          step={0.01}
          min={0}
          value={start.toFixed(2)}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) setLineTimes(line.id, v, end);
          }}
          className={num}
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-mute">End (s)</span>
        <input
          type="number"
          step={0.01}
          min={0}
          value={end.toFixed(2)}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) setLineTimes(line.id, start, v);
          }}
          className={num}
        />
      </label>
    </div>
  );
}
