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
- Export runs in real time and silently (see Phase 6 for what happens when the tab is hidden)

## Phase 6

Performance and production.

- **Watermark and licence.** Exports carry a small "Made with Lyrics Video Studio" mark (`lib/render/watermark.ts`), stamped after the lyrics. A licence key unlocks changing or removing it. Keys are ECDSA P-256 signatures checked offline in the browser (`lib/license`); only the public key ships. Set it up once with `npm run license:init` (writes `.license/private.jwk.json`, which is git-ignored: back it up, never commit it), then issue keys with `npm run license:issue -- --to "Name" [--days 365]`. Until `init` has run, no key is accepted and the mark always stays. This is a deterrent, not DRM: anyone who edits the JavaScript can skip a check that runs in their own browser.
- **Background queue.** "Add to queue" snapshots the project (lines, style, background, song) and returns at once, so you can keep editing, close the dialog, or queue other sizes and shapes. One job records at a time. The header button shows progress. Finished videos are written to IndexedDB (kept on disk by the browser, not in memory); the newest three are kept.
- **Error recovery.** Each panel sits in an error boundary, so one crash doesn't take down the editor; `app/error.tsx` and `global-error.tsx` catch the rest. Failed exports are classified (memory, encoder, blocked audio, decode, background) and offer a lighter retry (30 fps, then a smaller size, then standard sound). An unreadable saved session is set aside, not overwritten, and can be downloaded. Autosave retries after a failed write.
- **Crash recovery.** A flag is set while the app is open and cleared on a clean close; if it's still there next time, the resume prompt says the last session ended unexpectedly. Only one tab autosaves (Web Locks), so two tabs can't overwrite each other; the second can take over. Autosave also flushes on `pagehide`. Queued or running exports become "interrupted" after a reload and can be run again.
- **Memory.** Lyric layout is cached rather than re-measured every frame. Colour and image backgrounds are drawn once per export instead of per frame. Lyric rows are memoised and the timeline mounts only blocks near the visible window, which matters for songs with thousands of lines. Object URLs are revoked, the decoded song is shared between queued jobs of the same file and released when the queue goes idle, and results aren't held in RAM.
- **Mobile.** Sizes are capped on phones (1080p / 30 fps, 720p on low-memory devices) and MP4 is preferred. The audio context is unlocked in the tap that queues a job (iOS blocks it otherwise), and a stalled audio clock fails with a clear message instead of hanging. Finished videos can go through the share sheet. Touch handles on timeline blocks are larger, and the viewport and safe areas are set.
- **Export speed and size.** Hiding the tab pauses the recording and the audio together and resumes on return, so the file stays in sync. Still backgrounds use about 45% of the bitrate of moving footage, which keeps files much smaller at the same look.
- **Also fixed.** Download names now keep non-Latin titles (Khmer, Japanese…); before, `\w` erased them down to "lyric-video".

Tests: `npm test` (Vitest) covers the pure logic: error classification and retry steps, device limits, bitrate, queue state, layout cache, filename and licence checks.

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

All six phases are in. Possible next steps: faster-than-real-time export with WebCodecs and a muxer (the main thing the queue doesn't change: each export still takes as long as the song), per-word timestamps (enhanced LRC), the 15 text animation effects, and SRT import.
