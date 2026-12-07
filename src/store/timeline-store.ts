import { create } from "zustand";

export const PPS_MIN = 8;
export const PPS_MAX = 400;
export const SNAP_STEPS = [0.01, 0.05, 0.1, 0.25, 0.5, 1] as const;

interface TimelineState {
  /** pixels per second */
  pps: number;
  snapOn: boolean;
  snapStep: number;
  selectedId: string | null;
  setPps: (v: number) => void;
  setSnapOn: (v: boolean) => void;
  setSnapStep: (v: number) => void;
  select: (id: string | null) => void;
  restore: (p: Partial<{ pps: number; snapOn: boolean; snapStep: number }>) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const useTimelineStore = create<TimelineState>((set) => ({
  pps: 60,
  snapOn: true,
  snapStep: 0.1,
  selectedId: null,
  setPps: (v) => set({ pps: clamp(v, PPS_MIN, PPS_MAX) }),
  setSnapOn: (snapOn) => set({ snapOn }),
  setSnapStep: (snapStep) => set({ snapStep }),
  select: (selectedId) => set({ selectedId }),
  restore: (p) =>
    set({
      selectedId: null,
      ...(p.pps !== undefined ? { pps: clamp(p.pps, PPS_MIN, PPS_MAX) } : {}),
      ...(p.snapOn !== undefined ? { snapOn: p.snapOn } : {}),
      ...(p.snapStep !== undefined ? { snapStep: p.snapStep } : {}),
    }),
}));

export const snapTime = (t: number, on: boolean, step: number) =>
  Math.round((on ? Math.round(t / step) * step : t) * 1000) / 1000;
