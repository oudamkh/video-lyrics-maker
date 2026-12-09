"use client";

import { CheckField, ColorField, RangeField, SegmentedField, SelectField } from "@/components/ui";
import { FONTS } from "@/lib/fonts";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";
import type { FontKey } from "@/types/style";

const fontOptions = (Object.keys(FONTS) as FontKey[]).map((k) => ({ value: k, label: FONTS[k].label }));
const weightOptions = [400, 600, 800, 900].map((w) => ({
  value: w,
  label: { 400: "Regular", 600: "Semibold", 800: "Bold", 900: "Black" }[w] as string,
}));

export function StylePanel() {
  const { style, setStyle, resetStyle } = useStyleStore();
  const trackName = useProjectStore((s) => s.tracks.find((t) => t.id === s.activeTrackId)?.name);
  const trackCount = useProjectStore((s) => s.tracks.length);

  return (
    <div className="space-y-5">
      {trackCount > 1 && (
        <p className="rounded-lg bg-ink px-3 py-2 text-sm text-mute">
          Styling track <span className="font-semibold text-text">{trackName}</span>
        </p>
      )}
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Text</legend>
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Font" value={style.font} options={fontOptions} onChange={(font) => setStyle({ font })} />
          <SelectField label="Weight" value={style.weight} options={weightOptions} onChange={(weight) => setStyle({ weight })} />
        </div>
        <RangeField label="Size" value={style.sizePct} min={3} max={16} step={0.5} format={(v) => `${v}%`} onChange={(sizePct) => setStyle({ sizePct })} />
        <ColorField label="Text colour" value={style.color} onChange={(color) => setStyle({ color })} />
        <div className="grid grid-cols-2 gap-3">
          <RangeField label="Outline" value={style.outline} min={0} max={10} step={0.5} onChange={(outline) => setStyle({ outline })} />
          <ColorField label="Outline colour" value={style.outlineColor} onChange={(outlineColor) => setStyle({ outlineColor })} />
        </div>
        <RangeField label="Shadow" value={style.shadow} min={0} max={40} step={1} onChange={(shadow) => setStyle({ shadow })} />
        <CheckField label="Uppercase" checked={style.uppercase} onChange={(uppercase) => setStyle({ uppercase })} />
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Highlight</legend>
        <SegmentedField
          label="Mode"
          value={style.highlight}
          options={[
            { value: "none", label: "Off" },
            { value: "line", label: "Line" },
            { value: "word", label: "Word by word" },
          ]}
          onChange={(highlight) => setStyle({ highlight })}
        />
        <ColorField label="Highlight colour" value={style.highlightColor} onChange={(highlightColor) => setStyle({ highlightColor })} />
        <p className="text-xs text-mute">
          Word by word spreads each line's time across its words by length. Per-word timing comes later.
        </p>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Layout</legend>
        <SegmentedField
          label="Alignment"
          value={style.align}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Centre" },
            { value: "right", label: "Right" },
          ]}
          onChange={(align) => setStyle({ align })}
        />
        <RangeField label="Horizontal position" value={style.posX ?? 0.5} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(posX) => setStyle({ posX })} />
        <RangeField label="Vertical position" value={style.posY} min={0.1} max={0.9} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(posY) => setStyle({ posY })} />
        <RangeField label="Text width" value={style.maxWidth} min={0.4} max={0.95} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(maxWidth) => setStyle({ maxWidth })} />
        <RangeField label="Line spacing" value={style.lineHeight} min={1} max={1.8} step={0.05} onChange={(lineHeight) => setStyle({ lineHeight })} />
        <RangeField label="Fade in and out" value={style.fade} min={0} max={0.5} step={0.01} format={(v) => `${v.toFixed(2)} s`} onChange={(fade) => setStyle({ fade })} />
        <button type="button" onClick={() => setStyle({ posX: 0.5, posY: 0.5 })} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised">
          Centre the lyrics
        </button>
        <CheckField label="Show the next line, dimmed" checked={style.showNext} onChange={(showNext) => setStyle({ showNext })} />
      </fieldset>

      <button type="button" onClick={resetStyle} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised">
        Reset style
      </button>
    </div>
  );
}
