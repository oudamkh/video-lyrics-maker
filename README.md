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

## Export engine

Deterministic, frame by frame. `MediaRecorder` is **not** used unless the browser has no WebCodecs, and then only if you pick it yourself.

```
timeline ─▶ frame renderer ─▶ OffscreenCanvas ─▶ VideoEncoder ─┐
(frame grid)  (frame i = f(i))                   (WebCodecs)    ├─▶ MP4 muxer ─▶ file (OPFS)
song ─▶ decoder / gain ─▶ AudioEncoder (or copied untouched) ──┘
```

| Stage | File | What it guarantees |
|---|---|---|
| Timeline | `lib/export-engine/timeline.ts` | Frame i starts at `round(i·den·10⁶/num)` µs, computed from integers, never accumulated. 29.97 is 30000/1001 exactly. Durations add up to the total |
| Frame renderer | `frame-renderer.ts`, `lib/render/frame.ts` | Frame i is a pure function of (project, i): same pixels whatever was drawn before it, in any order, any number of times. Identical frames are reused, not redrawn |
| Video encoder | `video-stage.ts`, `codecs.ts` | Direct WebCodecs `VideoEncoder`: exact timestamps, keyframes on fixed frame numbers, variable bitrate with quality-first latency, H.264 High → Main → Baseline at the level the size and rate need |
| Audio | `audio-stage.ts` | WebCodecs `AudioEncoder` (through mediabunny, which also resamples), or the song's own packets copied bit for bit |
| Muxer | `muxer.ts` | MP4 or WebM written straight to a file in browser storage (OPFS), so length doesn't matter for memory. (mediabunny's muxer is the maintained successor of `mp4-muxer`) |
| Check | `verify.ts` | After export, decodes 6 frames from the finished file and confirms each is the right frame number and close to the renderer, and that audio and video agree in length |

**Smoothness.** The highlight used to be timed per word, which made its edge jump across each gap and change speed word to word (measured: worst 2.2 frames off a steady sweep at 30 fps). It now moves at a constant pixel speed along the whole line. **Motion smoothing** additionally averages 2, 4 or 8 moments inside each frame like a camera shutter (Auto: 4 up to 30 fps, 2 up to 60); frames where nothing moves are drawn once.

**What "deterministic" means here.** The same project always yields the same frames at the same timestamps, independent of machine speed or load. Whether the *compressed bytes* are identical depends on the encoder: with the software encoder two runs gave byte-identical video; a hardware encoder may differ between machines.

**Options.** MP4 (H.264 default; VP9 or AV1 optional) or WebM (VP9 or AV1); 15 to 60 fps including 23.976, 29.97, 59.94; 720p to 4K; encoder preference (automatic, hardware, software); sound quality; optional check of the output.

## Phase 6: performance & production

**Export**
- **Studio export** (the engine above): runs in a Web Worker, so the page stays responsive, and is usually faster than the song. The **compatibility recorder** (MediaRecorder, from Phase 5) is kept only for browsers without WebCodecs and for mixing in a background video's own sound; it is never chosen automatically and its frame timing is not exact
- **Sizes and rates**: HD 720p, Full HD 1080p, 2K, 4K; frame rates 15, 20, 24, 25, 30, 50, 60. File-size profile (Smaller / Balanced / Best). Presets (Phone, Balanced, Smooth, Best), with a phone-friendly default on mobile and "heavy" flags on sizes the device may struggle with. "Test this device" draws real frames at the chosen size to estimate speed. The dialog asks the browser's encoder whether a size / format / audio setting is supported before you start
- **Original sound quality**: an AAC song going into MP4, or an Opus / Vorbis song going into WebM, is copied into the video untouched (byte-identical packets). Anything else is re-encoded at up to 320 kbps. Volume or fade-out forces a re-encode
- **Optimization**: the background is drawn once and copied per frame; frames identical to the previous one skip drawing (`frameSignature`); background photos are decoded at the size they'll be drawn; background video is decoded in order rather than seeking per frame; bitrates are tuned for flat graphics
- **License watermark**: text and an optional logo, six positions, opacity and size, shown for the whole video, only the first N seconds, or only the last N. Settings save with the project; the logo is kept in this browser. Optionally shown on the live preview
- **Render queue**: add several exports; they run one at a time from a frozen copy of your project, so you can keep editing. Progress, speed, cancel, retry, download, preview. Finished exports and unfinished jobs survive a reload

**Editing**
- **Multi-track layers**: any number of lyric tracks (main, translation, credits), each with its own timing and style; hide, reorder, rename; read-only lanes on the timeline
- **Position on the preview**: drag the lyrics on the preview (snaps to centre lines, Alt turns snapping off), arrow keys nudge, double-click centres. Horizontal position is a style field, so templates, undo and export all honour it
- **Undo / redo** (Ctrl+Z, Ctrl+Shift+Z) across lyrics, timing, styles, tracks, background colour and video shape; typing and slider drags merge into one step
- **Keyboard shortcuts**: press `?` for the list
- **Virtualized timeline**: only the blocks and ruler ticks near the viewport are mounted
- **26 built-in templates** in 8 categories, plus your own

**Reliability**
- **Error recovery**: a crash in one section shows a message with "Try again" and "Restore last autosave" instead of blanking the editor. Errors are logged (no lyrics or file contents) and can be copied as diagnostics
- **Crash recovery**: each tab keeps a heartbeat; if the last session ended without closing cleanly, the resume prompt says so. Autosave keeps a second, older copy, and falls back to it if the newest is damaged. A job that was exporting when the page died comes back as "Interrupted" with Retry
- **Memory**: structural sharing in undo history, virtualized timeline, exports written to disk, finished-job blobs released, preview URLs revoked, large background images downscaled
- **Performance panel** (Alt+M): preview draw time (avg / p95) and frame rate, long tasks, JS heap (Chromium), last export speed and frames reused, plus "Copy diagnostics"
- **Project format versioning**: files carry a version; older files are upgraded on open (`src/lib/project/migrate.ts`), newer ones are refused with a clear message

## Tests

`npm test` runs the unit tests (rendering on a real canvas via `@napi-rs/canvas`: determinism, sweep linearity, supersampling; the frame grid; codec selection; history; shortcuts; migrations; recovery with `fake-indexeddb`; queue restore; metrics; positioning).

## Notes

- Studio export needs `VideoEncoder`, `AudioEncoder`, `VideoFrame` and `OffscreenCanvas`. MP4 with H.264 + AAC needs encoders some Linux builds of Chromium and Firefox lack: the dialog says so and offers WebM or another codec rather than quietly switching to the recorder
- Google Fonts are fetched by `next/font` at build time. Offline builds need network access once
- `public/` has no service worker: the app is not an offline PWA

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
  features/export/     export dialog, queue list, watermark section
  features/metrics/    performance panel
  features/tracks/     tracks panel and track bar
  features/shortcuts/  global key handler and help dialog
  lib/export/          formats, real-time recorder
  lib/export-engine/   timeline, frame-renderer, video-stage, audio-stage, muxer, verify, engine, worker
  lib/queue/           queue store, runner, persistence
  lib/                 history, shortcuts, tracks, crash, diagnostics, metrics, virtual, position, device, opfs
  lib/                 lrc, time, audio-metadata, fonts, aspect
  lib/render/          frame.ts (compose), text.ts (layout, highlight)
  lib/project/         schema (Zod), serialize, file (.lvs zip), idb, session
  store/               player-store, project-store, timeline-store, style-store
  types/
```

## Next

Possible next steps: per-word timestamps (enhanced LRC), the 15 text animation effects, SRT import, an offline PWA shell.
