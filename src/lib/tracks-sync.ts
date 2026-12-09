import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";

let installed = false;

/**
 * The Style panel edits `style-store.style`; each track owns its own style. This keeps the two in step:
 * edits flow into the active track, and switching track loads that track's style into the panel.
 * Reference checks stop the two subscriptions from echoing each other.
 */
export function installTrackSync() {
  if (installed) return;
  installed = true;

  useStyleStore.subscribe((s, prev) => {
    if (s.style === prev.style) return;
    const p = useProjectStore.getState();
    const active = p.tracks.find((t) => t.id === p.activeTrackId);
    if (active && active.style !== s.style) p.setActiveTrackStyle(s.style);
  });

  useProjectStore.subscribe((s, prev) => {
    if (s.tracks === prev.tracks && s.activeTrackId === prev.activeTrackId) return;
    const active = s.tracks.find((t) => t.id === s.activeTrackId);
    if (active && active.style !== useStyleStore.getState().style) useStyleStore.setState({ style: active.style });
  });
}
