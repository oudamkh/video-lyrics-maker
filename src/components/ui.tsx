"use client";

import { useId } from "react";

const label = "mb-1 flex items-center justify-between text-sm text-mute";

export function RangeField(p: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={label}>
        <span>{p.label}</span>
        <span className="tnum text-text">{p.format ? p.format(p.value) : p.value}</span>
      </label>
      <input
        id={id}
        type="range"
        min={p.min}
        max={p.max}
        step={p.step}
        value={p.value}
        onChange={(e) => p.onChange(Number(e.target.value))}
        className="w-full accent-[var(--color-stage)]"
      />
    </div>
  );
}

export function ColorField(p: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={label}>
        <span>{p.label}</span>
        <span className="tnum text-text">{p.value}</span>
      </label>
      <input
        id={id}
        type="color"
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        className="h-9 w-full cursor-pointer rounded-md border border-line bg-ink p-1"
      />
    </div>
  );
}

export function SelectField<T extends string | number>(p: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={label}>
        <span>{p.label}</span>
      </label>
      <select
        id={id}
        value={p.value}
        onChange={(e) => {
          const raw = e.target.value;
          const match = p.options.find((o) => String(o.value) === raw);
          if (match) p.onChange(match.value);
        }}
        className="w-full rounded-md border border-line bg-raised px-2 py-2 text-sm"
      >
        {p.options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function SegmentedField<T extends string>(p: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={p.label}>
      <div className={label}>
        <span>{p.label}</span>
      </div>
      <div className="flex gap-1 rounded-lg bg-ink p-1">
        {p.options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={p.value === o.value}
            onClick={() => p.onChange(o.value)}
            className={`flex-1 rounded-md px-2 py-1.5 text-sm ${
              p.value === o.value ? "bg-raised text-text" : "text-mute hover:text-text"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CheckField(p: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={p.checked}
        onChange={(e) => p.onChange(e.target.checked)}
        className="size-4 accent-[var(--color-stage)]"
      />
      {p.label}
    </label>
  );
}

export function TextField(p: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={label}>
        <span>{p.label}</span>
      </label>
      <input
        id={id}
        value={p.value}
        maxLength={p.maxLength}
        placeholder={p.placeholder}
        onChange={(e) => p.onChange(e.target.value)}
        className="w-full rounded-md border border-line bg-ink px-3 py-2.5 text-sm placeholder:text-mute sm:py-2"
      />
    </div>
  );
}
