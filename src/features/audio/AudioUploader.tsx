"use client";

import { useCallback, useRef, useState } from "react";
import { Music2, Upload, X } from "lucide-react";
import { extractAudioMetadata } from "@/lib/audio-metadata";
import { formatClock } from "@/lib/time";
import { useProjectStore } from "@/store/project-store";

export function AudioUploader() {
  const { meta, audioName, setAudio, clearAudio } = useProjectStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      if (!file.type.startsWith("audio/")) {
        setError("That file isn't audio. Choose an MP3, WAV, M4A, OGG or FLAC file.");
        return;
      }
      setError(null);
      setAudio(file, await extractAudioMetadata(file));
    },
    [setAudio],
  );

  if (meta) {
    return (
      <div className="flex items-center gap-4 rounded-xl border border-line bg-panel p-3">
        {meta.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={meta.coverUrl} alt="Album cover" className="size-16 rounded-lg object-cover" />
        ) : (
          <div className="grid size-16 place-items-center rounded-lg bg-raised text-mute">
            <Music2 aria-hidden className="size-6" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{meta.title}</p>
          <p className="truncate text-sm text-mute">
            {[meta.artist, meta.album].filter(Boolean).join(" – ") || audioName}
          </p>
          <p className="tnum mt-1 text-xs text-mute">
            {[
              meta.duration ? formatClock(meta.duration) : null,
              meta.bitrate ? `${meta.bitrate} kbps` : null,
              meta.sampleRate ? `${(meta.sampleRate / 1000).toFixed(1)} kHz` : null,
            ]
              .filter(Boolean)
              .join("  ·  ")}
          </p>
        </div>
        <button
          type="button"
          onClick={clearAudio}
          aria-label="Remove audio"
          className="rounded-md p-2 text-mute hover:bg-raised hover:text-text"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFile(e.dataTransfer.files[0]);
        }}
        className={`flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          dragging ? "border-stage bg-stage/10" : "border-line bg-panel hover:border-mute"
        }`}
      >
        <Upload aria-hidden className="size-6 text-stage" />
        <span className="font-semibold">Add your song</span>
        <span className="text-sm text-mute">Drop an audio file here or click to browse</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        className="sr-only"
        aria-label="Audio file"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
