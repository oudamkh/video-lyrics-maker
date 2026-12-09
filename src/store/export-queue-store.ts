import { create } from "zustand";
import type { JobRecord } from "@/lib/export/queue-core";

interface QueueState {
  jobs: JobRecord[];
  /** where the running job's live canvas is shown; set by the export dialog */
  mount: HTMLElement | null;
  setMount: (el: HTMLElement | null) => void;
  setJobs: (jobs: JobRecord[]) => void;
  add: (job: JobRecord) => void;
  patch: (id: string, patch: Partial<JobRecord>) => void;
  remove: (id: string) => void;
}

export const useExportQueue = create<QueueState>((set) => ({
  jobs: [],
  mount: null,
  setMount: (mount) => set({ mount }),
  setJobs: (jobs) => set({ jobs }),
  add: (job) => set((s) => ({ jobs: [...s.jobs, job] })),
  patch: (id, patch) => set((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) })),
  remove: (id) => set((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) })),
}));
