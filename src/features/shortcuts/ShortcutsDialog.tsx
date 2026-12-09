"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { SHORTCUTS } from "@/lib/shortcuts";
import { useUiStore } from "@/store/ui-store";


export function ShortcutsDialog() {
  const open = useUiStore((s) => s.shortcutsOpen);
  const setOpen = useUiStore((s) => s.setShortcutsOpen);
  const ref = useRef<HTMLDialogElement>(null);
  // decided after hydration so server and browser render the same text
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const groups = Array.from(new Set(SHORTCUTS.map((s) => s.group)));
  const label = (keys: string) => keys.replaceAll("Mod", mac ? "⌘" : "Ctrl");

  return (
    <dialog
      ref={ref}
      aria-labelledby="shortcuts-title"
      onClose={() => setOpen(false)}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-panel p-5 text-text backdrop:bg-black/70"
    >
      <div className="mb-3 flex items-center">
        <h2 id="shortcuts-title" className="mr-auto text-lg font-semibold">
          Keyboard shortcuts
        </h2>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-2 text-mute hover:bg-raised hover:text-text">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <p className="mb-4 text-sm text-mute">In the Sync tab, Space stamps a line instead of playing.</p>
      <div className="space-y-5">
        {groups.map((g) => (
          <section key={g} aria-label={g}>
            <h3 className="mb-1.5 text-sm font-semibold">{g}</h3>
            <dl className="divide-y divide-line/60 rounded-lg border border-line">
              {SHORTCUTS.filter((s) => s.group === g).map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-4 px-3 py-1.5 text-sm">
                  <dt className="text-mute">{s.label}</dt>
                  <dd>
                    <kbd className="rounded bg-raised px-2 py-0.5 text-xs">{label(s.keys)}</kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </dialog>
  );
}
