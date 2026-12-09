import { LICENSE_PUBLIC_KEY } from "./public-key";

export const LICENSE_PREFIX = "LVS1";

export interface LicensePayload {
  /** who the licence was issued to */
  sub: string;
  plan: string;
  /** issued at, ms since epoch */
  iat: number;
  /** optional expiry, ms since epoch */
  exp?: number;
}

export type LicenseStatus =
  | { state: "none" }
  | { state: "unconfigured" }
  | { state: "valid"; payload: LicensePayload }
  | { state: "expired"; payload: LicensePayload }
  | { state: "invalid"; reason: string };

function fromB64Url(s: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const licensingConfigured = (key: JsonWebKey | null = LICENSE_PUBLIC_KEY) => key !== null;

/**
 * Checks a licence key offline. Format: `LVS1.<payload>.<signature>` (base64url), where the
 * signature is ECDSA P-256 / SHA-256 over `LVS1.<payload>`. Only the public key ships with the app.
 *
 * This is a deterrent, not DRM: everything runs in the visitor's browser, so someone who edits the
 * JavaScript can skip the check. Real enforcement needs a server.
 */
export async function verifyLicense(
  token: string,
  key: JsonWebKey | null = LICENSE_PUBLIC_KEY,
  now: number = Date.now(),
): Promise<LicenseStatus> {
  if (!key) return { state: "unconfigured" };
  const trimmed = token.trim();
  if (!trimmed) return { state: "none" };

  const parts = trimmed.split(".");
  if (parts.length !== 3 || parts[0] !== LICENSE_PREFIX) {
    return { state: "invalid", reason: "That doesn't look like a licence key." };
  }
  try {
    const pub = await crypto.subtle.importKey("jwk", key, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, fromB64Url(parts[2]), data);
    if (!ok) return { state: "invalid", reason: "This licence key isn't valid." };

    const payload = JSON.parse(new TextDecoder().decode(fromB64Url(parts[1]))) as LicensePayload;
    if (typeof payload.sub !== "string" || typeof payload.iat !== "number") {
      return { state: "invalid", reason: "This licence key is damaged." };
    }
    if (typeof payload.exp === "number" && payload.exp < now) return { state: "expired", payload };
    return { state: "valid", payload };
  } catch {
    return { state: "invalid", reason: "This licence key couldn't be read." };
  }
}
