#!/usr/bin/env node
// npm run license:init                      create a signing key pair (once)
// npm run license:issue -- --to "Name" [--days 365] [--plan pro]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateKeyPair, issueToken, publicKeySource } from "./license-lib.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const privatePath = resolve(root, ".license/private.jwk.json");
const publicPath = resolve(root, "src/lib/license/public-key.ts");

const [cmd, ...rest] = process.argv.slice(2);
const flag = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
};

if (cmd === "init") {
  if (existsSync(privatePath)) {
    console.error(`A private key already exists at ${privatePath}.\nDelete it only if you want to invalidate every licence issued so far.`);
    process.exit(1);
  }
  const { privateJwk, publicJwk } = await generateKeyPair();
  mkdirSync(dirname(privatePath), { recursive: true });
  writeFileSync(privatePath, JSON.stringify(privateJwk, null, 2), { mode: 0o600 });
  writeFileSync(publicPath, publicKeySource(publicJwk));
  console.log(`Private key: ${privatePath}  (back this up; never commit it)\nPublic key:  ${publicPath}  (commit this)`);
} else if (cmd === "issue") {
  if (!existsSync(privatePath)) {
    console.error("No private key. Run `npm run license:init` first.");
    process.exit(1);
  }
  const days = flag("days") ? Number(flag("days")) : undefined;
  const token = await issueToken(JSON.parse(readFileSync(privatePath, "utf8")), {
    sub: flag("to"),
    plan: flag("plan"),
    days,
  });
  console.log(token);
} else {
  console.error("Usage: license.mjs init | issue --to <name> [--days N] [--plan name]");
  process.exit(1);
}
