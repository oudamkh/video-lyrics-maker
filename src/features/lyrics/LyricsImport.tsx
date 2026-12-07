"use client";

import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { useProjectStore } from "@/store/project-store";

export function LyricsImport() {
  const importLyrics = useProjectStore((s) => s.importLyrics);
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    importLyrics(await file.text());
  }

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium" htmlFor="lyrics-paste">
        Paste lyrics or LRC
      </label>
      <textarea
        id="lyrics-paste"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        placeholder={"One line per lyric.\nTimed [mm:ss.xx] lines work too."}
        className="w-full resize-y rounded-lg border border-line bg-ink p-3 text-sm placeholder:text-mute"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!text.trim()}
          onClick={() => {
            importLyrics(text);
            setText("");
          }}
          className="rounded-lg bg-stage px-4 py-2 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-40"
        >
          Import lyrics
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-sm hover:bg-raised"
        >
          <FileUp aria-hidden className="size-4" />
          Open .lrc or .txt
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".lrc,.txt,text/plain"
          className="sr-only"
          aria-label="Lyrics file"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>
    </div>
  );
}
