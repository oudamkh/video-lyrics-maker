# Lyrics Video Studio

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Zustand · WaveSurfer.js

## Run

```bash
npm install
npm run dev
```

## Phase 1

- Audio upload (drag and drop) with metadata: title, artist, album, cover art, bitrate, sample rate
- WaveSurfer waveform with click-to-seek, play/pause, ±5s skip, playback speed
- Lyrics editor: paste plain text or LRC, open .lrc/.txt, edit/delete/add lines, export .lrc
- LRC parser: multi-timestamp lines, metadata tags, `[offset:]`
- Karaoke sync: Space stamps the current line, Backspace redoes the previous one, P plays/pauses

## Phase 2

- Timeline under the editor: lyric blocks you drag to move and resize from either edge (`react-rnd`)
- Zoom (buttons, slider, Ctrl + scroll around the cursor, fit-to-song), ruler, playhead that follows playback
- Snap grid (0.01–1 s) with a visible grid at readable zoom levels
- Overlapping lines are packed into lanes; list order re-sorts by time
- Keyboard: focus a block, arrows nudge, Shift ×10, Alt + arrows change the end
- Numeric start/end inputs for the selected block

## Phase 3

- Canvas preview (16:9, 9:16, 1:1) driven by `renderFrame()`, a pure function of time + lyrics + style + background, so export can reuse it
- Text styling: font, weight, size, colours, outline, shadow, alignment, position, width, line spacing, uppercase, fade
- Backgrounds: colour, image, video (loops silently, synced to the song), darken overlay. GIFs show their first frame only
- Highlighting: off, whole line, or word by word. Word timing is spread across the line by word length; works for languages written without spaces via `Intl.Segmenter`
- Shows a sample line while nothing is timed, so you can style before syncing

## Phase 4

- **Autosave** to IndexedDB (debounced, plus a flush when the tab is hidden). Audio and background files are stored once and only rewritten when they change. On the next visit you're offered Resume or Start fresh; autosave stays off until you choose, so an empty editor never overwrites a saved session
- **Project files** (`.lvs`): a zip of `project.json` plus the original audio and background. Open and Save to file in the header. Files are validated with Zod before anything is loaded
- **Templates**: 8 built in (live thumbnails drawn by the same render function) plus "Save look" for your own, kept in IndexedDB

## Phase 5

- **Export video** (header button): WebM, plus MP4 (H.264 + AAC) in browsers whose `MediaRecorder` supports it. The dialog only offers formats the browser can actually record
- Frames come from the same `renderFrame()` as the preview, at 720p or 1080p and 24/30/60 fps, in any of the three video shapes
- **Size**: HD 720p, Full HD 1080p, 2K 1440p, 4K 2160p (16:9 gives 1280×720 up to 3840×2160; portrait and square follow the same short side). **Frame rate**: 25, 30 or 60 fps, with bitrate scaled to the pixel rate. The dialog asks the browser's encoder (WebCodecs) whether the combination is supported and shows an estimated file size
- **Sound quality**: Original (the song's own sample rate, 320 kbps), High (192 kbps) or Standard (128 kbps)
- **Audio mix** in Web Audio: music volume, fade-out at the end, and optionally the background video's own sound mixed in at its own volume
- Live view of the frames being recorded, progress bar, cancel, then an in-page player and download
- WebM duration is patched in afterwards (`webm-duration-fix`) so the file is seekable
- Export runs in real time and silently. Keep the tab in front: a hidden tab throttles drawing, and the dialog warns if that happened

## Layout

```
src/
  app/                 layout, page, globals.css (theme tokens)
  features/audio/      uploader, waveform, transport
  features/lyrics/     editor, import, karaoke sync
  features/timeline/   timeline, blocks, ruler, playhead
  features/preview/    canvas preview + render loop
  features/style/      style and backdrop panels
  features/templates/  built-in + saved templates
  features/project/    session manager (autosave), toolbar, notices
  features/export/     export dialog
  lib/export/          formats (support detection), exporter (record + mix)
  lib/                 lrc, time, audio-metadata, fonts, aspect
  lib/render/          frame.ts (compose), text.ts (layout, highlight)
  lib/project/         schema (Zod), serialize, file (.lvs zip), idb, session
  store/               player-store, project-store, timeline-store, style-store
  types/
```

## Next

All five phases are in. Possible next steps: per-word timestamps (enhanced LRC), the 15 text animation effects, SRT import, and faster-than-real-time export with WebCodecs.
