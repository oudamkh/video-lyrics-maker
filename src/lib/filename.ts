/**
 * Safe download name that keeps Unicode (Khmer, Thai, Japanese…). The old `[^\w\- ]` filter was
 * ASCII-only, so a non-Latin song title collapsed to the fallback.
 */
export function safeFileName(title: string | null | undefined, fallback = "lyric-video"): string {
  const cleaned = (title ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/[. ]+$/, "");
  const capped = Array.from(cleaned).slice(0, 80).join("").trim();
  return capped || fallback;
}
