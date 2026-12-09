/**
 * The PUBLIC half of the licence-signing key. Run `npm run license:init` to generate a key pair:
 * it writes the private key to `.license/private.jwk.json` (git-ignored: keep it safe) and replaces
 * this file with the matching public key. While this is null, no licence can be accepted and every
 * export carries the watermark.
 */
export const LICENSE_PUBLIC_KEY: JsonWebKey | null = null;
