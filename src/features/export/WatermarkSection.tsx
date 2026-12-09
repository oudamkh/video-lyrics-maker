"use client";

import { useRef } from "react";
import { ImagePlus, X } from "lucide-react";
import { CheckField, RangeField, SelectField, TextField } from "@/components/ui";
import { useWatermarkStore, WATERMARK_PRESETS } from "@/store/watermark-store";
import type { WatermarkPosition } from "@/types/style";

const POSITIONS: { value: WatermarkPosition; label: string }[] = [
  { value: "bottom-right", label: "Bottom right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom centre" },
  { value: "top-right", label: "Top right" },
  { value: "top-left", label: "Top left" },
  { value: "center", label: "Centre" },
];

export function WatermarkSection() {
  const { config, logo, set, setLogo } = useWatermarkStore();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-3">
      <CheckField label="Add a license watermark to the video" checked={config.enabled} onChange={(enabled) => set({ enabled })} />
      {config.enabled && (
        <div className="space-y-3 rounded-lg border border-line p-3">
          <SelectField
            label="Start from"
            value=""
            options={[{ value: "", label: "Choose a ready-made line…" }, ...WATERMARK_PRESETS.map((p) => ({ value: p.text, label: p.label }))]}
            onChange={(text) => text && set({ text })}
          />
          <TextField label="Text" value={config.text} onChange={(text) => set({ text })} maxLength={200} placeholder="© 2026 Your name" />

          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Position" value={config.position} options={POSITIONS} onChange={(position) => set({ position })} />
            <SelectField
              label="Show"
              value={config.when}
              options={[
                { value: "always", label: "Whole video" },
                { value: "intro", label: "First seconds" },
                { value: "outro", label: "Last seconds" },
              ]}
              onChange={(when) => set({ when })}
            />
          </div>
          {config.when !== "always" && (
            <RangeField label="Seconds shown" value={config.seconds} min={2} max={30} step={1} format={(v) => `${v} s`} onChange={(seconds) => set({ seconds })} />
          )}
          <RangeField label="Opacity" value={config.opacity} min={0.1} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(opacity) => set({ opacity })} />
          <RangeField label="Size" value={config.sizePct} min={1.5} max={6} step={0.1} format={(v) => `${v.toFixed(1)}%`} onChange={(sizePct) => set({ sizePct })} />

          <div className="space-y-2">
            <p className="text-sm text-mute">Logo (optional)</p>
            {logo ? (
              <div className="flex items-center gap-2 rounded-lg border border-line bg-ink px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm">{logo.name}</span>
                <button type="button" onClick={() => setLogo(null)} aria-label="Remove logo" className="rounded p-1.5 text-mute hover:bg-raised hover:text-text">
                  <X aria-hidden className="size-4" />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line text-sm hover:border-mute">
                <ImagePlus aria-hidden className="size-4 text-stage" /> Add a logo image
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              aria-label="Watermark logo"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setLogo(f);
                e.target.value = "";
              }}
            />
          </div>
          <CheckField label="Show it on the preview too" checked={config.showInPreview} onChange={(showInPreview) => set({ showInPreview })} />
        </div>
      )}
    </div>
  );
}
