import { create } from "zustand";
import { idbDel, idbGet, idbSet } from "@/lib/project/idb";
import { licensingConfigured, verifyLicense, type LicenseStatus } from "@/lib/license/token";

const KEY = "license";
const idle = (): LicenseStatus => (licensingConfigured() ? { state: "none" } : { state: "unconfigured" });

interface LicenseState {
  token: string | null;
  status: LicenseStatus;
  /** why the last attempt to activate failed */
  error: string | null;
  checked: boolean;
  init: () => Promise<void>;
  activate: (raw: string) => Promise<boolean>;
  remove: () => Promise<void>;
}

export const useLicenseStore = create<LicenseState>((set, get) => ({
  token: null,
  status: idle(),
  error: null,
  checked: false,
  init: async () => {
    if (get().checked) return;
    const token = await idbGet<string>(KEY);
    if (typeof token === "string" && token) {
      set({ token, status: await verifyLicense(token), checked: true });
    } else {
      set({ checked: true });
    }
  },
  activate: async (raw) => {
    const status = await verifyLicense(raw);
    if (status.state === "valid") {
      const token = raw.trim();
      await idbSet(KEY, token);
      set({ token, status, error: null });
      return true;
    }
    set({
      error:
        status.state === "invalid"
          ? status.reason
          : status.state === "expired"
            ? "This licence key has expired."
            : status.state === "unconfigured"
              ? "This build has no licence key configured."
              : "Paste a licence key first.",
    });
    return false;
  },
  remove: async () => {
    await idbDel(KEY);
    set({ token: null, status: idle(), error: null });
  },
}));
