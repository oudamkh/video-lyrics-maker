import { redo, undo } from "@/lib/history";
import { saveProjectFile } from "@/lib/project/session";
import type { ShortcutId } from "@/lib/shortcuts";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { useTimelineStore } from "@/store/timeline-store";
import { useUiStore } from "@/store/ui-store";
import type { EditorMode } from "@/types/lyrics";

const TABS: Partial<Record<ShortcutId, EditorMode>> = {
  tabLyrics: "edit",
  tabSync: "sync",
  tabStyle: "style",
  tabBackdrop: "background",
  tabTemplates: "templates",
  tabTracks: "tracks",
};

export const FIT_TIMELINE_EVENT = "lvs:fit-timeline";

export function runShortcut(id: ShortcutId) {
  const player = usePlayerStore.getState();
  const project = useProjectStore.getState();
  const tl = useTimelineStore.getState();
  const ui = useUiStore.getState();

  const tab = TABS[id];
  if (tab) return project.setMode(tab);

  const selected = project.lines.find((l) => l.id === tl.selectedId);

  switch (id) {
    case "playPause": return player.toggle();
    case "seekBack": return player.skip(-1);
    case "seekForward": return player.skip(1);
    case "seekBackBig": return player.skip(-5);
    case "seekForwardBig": return player.skip(5);
    case "toStart": return player.seek(0);
    case "toEnd": return player.seek(player.duration);
    case "undo": return void undo();
    case "redo": return void redo();
    case "save": return void saveProjectFile();
    case "export": return ui.setExportOpen(true);
    case "zoomIn": return tl.setPps(tl.pps * 1.25);
    case "zoomOut": return tl.setPps(tl.pps / 1.25);
    case "fitTimeline": return void window.dispatchEvent(new Event(FIT_TIMELINE_EVENT));
    case "deleteLine":
      return selected ? project.removeLine(selected.id) : undefined;
    case "setStart": {
      if (!selected || selected.start === null || selected.end === null) return;
      const now = player.now();
      const len = selected.end - selected.start;
      return project.setLineTimes(selected.id, now, selected.end > now + 0.1 ? selected.end : now + len);
    }
    case "setEnd": {
      if (!selected || selected.start === null) return;
      const now = player.now();
      return now > selected.start + 0.1 ? project.setLineTimes(selected.id, selected.start, now) : undefined;
    }
    case "prevTrack":
    case "nextTrack": {
      const i = project.tracks.findIndex((t) => t.id === project.activeTrackId);
      const j = i + (id === "nextTrack" ? 1 : -1);
      return project.tracks[j] ? project.setActiveTrack(project.tracks[j].id) : undefined;
    }
    case "help": return ui.setShortcutsOpen(true);
    case "metrics": return ui.toggleMetrics();
  }
}
