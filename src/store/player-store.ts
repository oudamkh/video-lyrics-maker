import { create } from "zustand";
import type WaveSurfer from "wavesurfer.js";

interface PlayerState {
  ws: WaveSurfer | null;
  ready: boolean;
  playing: boolean;
  currentTime: number;
  duration: number;
  rate: number;
  attach: (ws: WaveSurfer) => void;
  detach: () => void;
  setReady: (v: boolean) => void;
  setPlaying: (v: boolean) => void;
  setTime: (t: number) => void;
  setDuration: (d: number) => void;
  /** Frame-accurate time straight from the media element. */
  now: () => number;
  toggle: () => void;
  seek: (t: number) => void;
  skip: (delta: number) => void;
  setRate: (r: number) => void;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  ws: null,
  ready: false,
  playing: false,
  currentTime: 0,
  duration: 0,
  rate: 1,
  attach: (ws) => set({ ws }),
  detach: () => set({ ws: null, ready: false, playing: false, currentTime: 0, duration: 0 }),
  setReady: (ready) => set({ ready }),
  setPlaying: (playing) => set({ playing }),
  setTime: (currentTime) => set({ currentTime }),
  setDuration: (duration) => set({ duration }),
  now: () => get().ws?.getCurrentTime() ?? get().currentTime,
  toggle: () => void get().ws?.playPause(),
  seek: (t) => {
    const { ws, duration } = get();
    if (!ws) return;
    const clamped = Math.min(Math.max(0, t), duration || t);
    ws.setTime(clamped);
    set({ currentTime: clamped });
  },
  skip: (delta) => get().seek(get().now() + delta),
  setRate: (rate) => {
    get().ws?.setPlaybackRate(rate, true);
    set({ rate });
  },
}));
