"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { idbGet, idbSet } from "@/lib/project/idb";
import { renderFrame } from "@/lib/render/frame";
import { BUILTIN_TEMPLATES, isTemplate, TEMPLATE_CATEGORIES, type Template, type TemplateCategory } from "@/lib/templates";
import { DEFAULT_STYLE, useStyleStore } from "@/store/style-store";

const TEMPLATES_KEY = "templates";

function Thumb({ template }: { template: Template }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const merged = { ...DEFAULT_STYLE, ...template.style };
    renderFrame(ctx, 320, 180, {
      t: 2,
      layers: [
        {
          lines: [{ id: "s", text: "Sing it loud", start: 0, end: 4 }],
          style: { ...merged, sizePct: merged.sizePct * 1.5, posY: 0.5, maxWidth: 0.9, showNext: false },
        },
      ],
      background: { kind: "color", color: template.background.color, dim: template.background.dim, url: null, fileName: null, file: null },
      source: null,
    });
  }, [template]);
  return <canvas ref={ref} width={320} height={180} aria-hidden className="w-full rounded-md" />;
}

export function TemplatesPanel() {
  const applyTemplate = useStyleStore((s) => s.applyTemplate);
  const [custom, setCustom] = useState<Template[]>([]);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<TemplateCategory | "All">("All");
  const shown = category === "All" ? BUILTIN_TEMPLATES : BUILTIN_TEMPLATES.filter((t) => t.category === category);

  useEffect(() => {
    void idbGet<unknown>(TEMPLATES_KEY).then((v) => setCustom(Array.isArray(v) ? v.filter(isTemplate) : []));
  }, []);

  async function saveCurrent() {
    const trimmed = name.trim();
    if (!trimmed) return;
    const { style, background } = useStyleStore.getState();
    const next = [
      ...custom,
      { id: crypto.randomUUID(), name: trimmed, style, background: { color: background.color, dim: background.dim } },
    ];
    setCustom(next);
    setName("");
    await idbSet(TEMPLATES_KEY, next);
  }

  async function remove(id: string) {
    const next = custom.filter((t) => t.id !== id);
    setCustom(next);
    await idbSet(TEMPLATES_KEY, next);
  }

  const card = (t: Template, removable: boolean) => (
    <li key={t.id} className="relative">
      <button
        type="button"
        onClick={() => applyTemplate(t.style, t.background)}
        className="block w-full rounded-lg border border-line p-1.5 text-left hover:border-mute"
      >
        <Thumb template={t} />
        <span className="mt-1.5 block truncate px-0.5 text-sm">{t.name}</span>
      </button>
      {removable && (
        <button
          type="button"
          onClick={() => void remove(t.id)}
          aria-label={`Delete template ${t.name}`}
          className="absolute right-2.5 top-2.5 rounded bg-ink/80 p-1.5 text-mute hover:text-red-300"
        >
          <Trash2 aria-hidden className="size-3.5" />
        </button>
      )}
    </li>
  );

  return (
    <div className="space-y-5">
      <p className="text-sm text-mute">
        A template sets the text style and background colour. It keeps your lyrics, timing, background file and video shape.
      </p>
      <div role="group" aria-label="Template category" className="flex flex-wrap gap-1.5">
        {(["All", ...TEMPLATE_CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={`min-h-9 rounded-full border px-3 py-1 text-sm ${category === c ? "border-stage bg-stage/15" : "border-line text-mute hover:text-text"}`}
          >
            {c}
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-3">{shown.map((t) => card(t, false))}</ul>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold">Your templates</h3>
        {custom.length > 0 && <ul className="grid grid-cols-2 gap-3">{custom.map((t) => card(t, true))}</ul>}
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="template-name">
            Template name
          </label>
          <input
            id="template-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void saveCurrent()}
            placeholder="Name this look"
            className="min-w-0 flex-1 rounded-md border border-line bg-ink px-3 py-1.5 text-sm placeholder:text-mute"
          />
          <button
            type="button"
            onClick={() => void saveCurrent()}
            disabled={!name.trim()}
            className="rounded-md bg-stage px-3 py-1.5 text-sm font-semibold text-ink hover:brightness-110 disabled:opacity-40"
          >
            Save look
          </button>
        </div>
      </div>
    </div>
  );
}
