"use client";

import { useEffect, useState } from "react";
import { BadgeCheck } from "lucide-react";
import { CheckField, SelectField } from "@/components/ui";
import { WATERMARK_POSITIONS, type WatermarkPosition } from "@/lib/render/watermark";
import { useLicenseStore } from "@/store/license-store";

export interface WatermarkChoice {
  on: boolean;
  text: string;
  position: WatermarkPosition;
}

/** Watermark controls. Without a licence the standard mark is always added; a licence unlocks changing or removing it. */
export function LicenseSection({
  value,
  onChange,
}: Readonly<{ value: WatermarkChoice; onChange: (v: WatermarkChoice) => void }>) {
  const { status, error, activate, remove, init } = useLicenseStore();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void init();
  }, [init]);

  if (status.state === "valid") {
    return (
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Watermark</legend>
        <p className="flex items-center gap-2 text-sm text-mute">
          <BadgeCheck aria-hidden className="size-4 text-stage" />
          Licensed to {status.payload.sub}
          {status.payload.exp ? ` until ${new Date(status.payload.exp).toLocaleDateString()}` : ""}
        </p>
        <CheckField label="Add a watermark" checked={value.on} onChange={(on) => onChange({ ...value, on })} />
        {value.on && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block text-mute">Text</span>
              <input
                value={value.text}
                maxLength={80}
                onChange={(e) => onChange({ ...value, text: e.target.value })}
                className="w-full rounded-md border border-line bg-ink px-2 py-2 text-sm"
              />
            </label>
            <SelectField
              label="Position"
              value={value.position}
              options={WATERMARK_POSITIONS}
              onChange={(position) => onChange({ ...value, position })}
            />
          </div>
        )}
        <button type="button" onClick={() => void remove()} className="text-xs text-mute hover:text-text hover:underline">
          Remove licence from this browser
        </button>
      </fieldset>
    );
  }

  const unconfigured = status.state === "unconfigured";
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm font-semibold">Watermark</legend>
      <p className="text-sm text-mute">
        Exports carry a small “Made with Lyrics Video Studio” mark. A licence key removes it or lets you change it.
      </p>
      {unconfigured ? (
        <p className="text-xs text-mute">This build has no licence key set up yet, so the mark can't be removed.</p>
      ) : (
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="license-key">
            Licence key
          </label>
          <input
            id="license-key"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Paste licence key"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-md border border-line bg-ink px-3 py-1.5 text-sm placeholder:text-mute"
          />
          <button
            type="button"
            disabled={!key.trim() || busy}
            onClick={async () => {
              setBusy(true);
              if (await activate(key)) setKey("");
              setBusy(false);
            }}
            className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised disabled:opacity-40"
          >
            Activate
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-200">
          {error}
        </p>
      )}
    </fieldset>
  );
}
