import { idbGet, idbSet, idbDel } from "@/lib/project/idb";
import { DEFAULT_WATERMARK, useWatermarkStore } from "@/store/watermark-store";
import type { WatermarkConfig } from "@/types/style";

const CONFIG = "wm:config";
const LOGO = "wm:logo";

/** Remember the last watermark settings and logo for new projects. A loaded project's own settings win. */
export async function loadWatermarkPrefs() {
  const [cfg, logo] = await Promise.all([idbGet<Partial<WatermarkConfig>>(CONFIG), idbGet<Blob>(LOGO)]);
  useWatermarkStore.setState({
    config: { ...DEFAULT_WATERMARK, ...(cfg ?? {}) },
    logo: logo ? (logo instanceof File ? logo : new File([logo], "logo", { type: logo.type })) : null,
  });
}

let installed = false;
export function installWatermarkPersistence() {
  if (installed) return;
  installed = true;
  let t: ReturnType<typeof setTimeout> | undefined;
  useWatermarkStore.subscribe((s, prev) => {
    clearTimeout(t);
    t = setTimeout(async () => {
      if (s.config !== prev.config) await idbSet(CONFIG, s.config);
      if (s.logo !== prev.logo) await (s.logo ? idbSet(LOGO, s.logo) : idbDel(LOGO));
    }, 400);
  });
}
