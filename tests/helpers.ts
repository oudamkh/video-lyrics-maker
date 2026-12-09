import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { DEFAULT_BACKGROUND, DEFAULT_STYLE, useStyleStore } from "@/store/style-store";
import { useTimelineStore } from "@/store/timeline-store";
import { installTrackSync } from "@/lib/tracks-sync";

installTrackSync();

/** Fresh stores for each test. */
export function resetAll() {
  useProjectStore.getState().reset();
  useStyleStore.setState({ style: DEFAULT_STYLE, background: DEFAULT_BACKGROUND, aspect: "16:9" });
  useTimelineStore.getState().restore({});
  usePlayerStore.setState({ duration: 60, currentTime: 0, ws: null, ready: false, playing: false });
}
