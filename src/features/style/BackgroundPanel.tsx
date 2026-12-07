"use client";

import { useRef } from "react";
import { ImagePlus, X } from "lucide-react";
import { ColorField, RangeField } from "@/components/ui";
import { useStyleStore } from "@/store/style-store";

export function BackgroundPanel() {
  const { background, setBackground, setBackgroundFile, clearBackgroundFile } = useStyleStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const isGif = background.file?.type === "image/gif";

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-semibold">Image or video</p>
        {background.fileName ? (
          <div className="flex items-center gap-2 rounded-lg border border-line bg-ink px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-sm">{background.fileName}</span>
            <button
              type="button"
              onClick={clearBackgroundFile}
              aria-label="Remove background file"
              className="rounded p-1.5 text-mute hover:bg-raised hover:text-text"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line px-4 py-6 text-sm hover:border-mute"
          >
            <ImagePlus aria-hidden className="size-4 text-stage" />
            Choose an image, GIF or video
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          className="sr-only"
          aria-label="Background file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setBackgroundFile(f);
            e.target.value = "";
          }}
        />
        {isGif && (
          <p className="text-xs text-mute">
            Canvas shows a GIF's first frame only. For motion, convert it to MP4 or WebM and add that instead.
          </p>
        )}
        {background.kind === "video" && (
          <p className="text-xs text-mute">The video loops and plays silently, in step with the song.</p>
        )}
      </div>

      <ColorField label="Background colour" value={background.color} onChange={(color) => setBackground({ color })} />
      <RangeField
        label="Darken"
        value={background.dim}
        min={0}
        max={0.9}
        step={0.01}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(dim) => setBackground({ dim })}
      />
    </div>
  );
}
