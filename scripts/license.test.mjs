import { describe, expect, it } from "vitest";
import { verifyLicense } from "../src/lib/license/token.ts";
import { generateKeyPair, issueToken } from "./license-lib.mjs";

describe("licence keys", async () => {
  const { privateJwk, publicJwk } = await generateKeyPair();
  const other = await generateKeyPair();

  it("accepts a key signed by the matching private key", async () => {
    const token = await issueToken(privateJwk, { sub: "Oudam", plan: "pro" });
    const status = await verifyLicense(token, publicJwk);
    expect(status.state).toBe("valid");
    expect(status.payload.sub).toBe("Oudam");
  });

  it("keeps non-Latin names intact", async () => {
    const status = await verifyLicense(await issueToken(privateJwk, { sub: "អ៊ូដាំ" }), publicJwk);
    expect(status.payload.sub).toBe("អ៊ូដាំ");
  });

  it("rejects a key signed by someone else's private key", async () => {
    const forged = await issueToken(other.privateJwk, { sub: "Mallory" });
    expect((await verifyLicense(forged, publicJwk)).state).toBe("invalid");
  });

  it("rejects a key whose payload was edited after signing", async () => {
    const [p, body, sig] = (await issueToken(privateJwk, { sub: "Oudam" })).split(".");
    const edited = Buffer.from(JSON.stringify({ sub: "Someone else", plan: "pro", iat: 1 })).toString("base64url");
    expect(body).not.toBe(edited);
    expect((await verifyLicense([p, edited, sig].join("."), publicJwk)).state).toBe("invalid");
  });

  it("reports expiry", async () => {
    const token = await issueToken(privateJwk, { sub: "Oudam", days: 1 });
    expect((await verifyLicense(token, publicJwk, Date.now() + 2 * 86_400_000)).state).toBe("expired");
    expect((await verifyLicense(token, publicJwk, Date.now())).state).toBe("valid");
  });

  it("handles junk, blank input and a build with no key configured", async () => {
    expect((await verifyLicense("not-a-key", publicJwk)).state).toBe("invalid");
    expect((await verifyLicense("LVS1.x.y", publicJwk)).state).toBe("invalid");
    expect((await verifyLicense("   ", publicJwk)).state).toBe("none");
    expect((await verifyLicense("anything", null)).state).toBe("unconfigured");
  });
});
