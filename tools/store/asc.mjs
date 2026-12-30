#!/usr/bin/env node
// Small App Store Connect API client. No dependencies.
//
//   node asc.mjs GET  "/v1/apps?filter[bundleId]=app.ramblehollow"
//   node asc.mjs POST /v1/bundleIds body.json
//   node asc.mjs PATCH /v1/appInfos/<id> body.json
//   node asc.mjs DELETE /v1/profiles/<id>
//
// Reads the key from ASC_KEY_PATH (a .p8 file) and the ids from ASC_KEY_ID and
// ASC_ISSUER_ID. Prints the HTTP status on stderr and the JSON body on stdout.
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const { ASC_KEY_PATH, ASC_KEY_ID, ASC_ISSUER_ID } = process.env;
if (!ASC_KEY_PATH || !ASC_KEY_ID || !ASC_ISSUER_ID) {
  console.error('Set ASC_KEY_PATH, ASC_KEY_ID and ASC_ISSUER_ID.');
  process.exit(2);
}

const b64url = (input) => Buffer.from(input).toString('base64url');

export function token() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({ iss: ASC_ISSUER_ID, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' }),
  );
  const key = createPrivateKey(readFileSync(ASC_KEY_PATH));
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), {
    key,
    dsaEncoding: 'ieee-p1363',
  });
  return `${header}.${payload}.${b64url(signature)}`;
}

const [method = 'GET', path, bodyFile] = process.argv.slice(2);
if (!path) {
  console.error('usage: asc.mjs <METHOD> <path> [body.json]');
  process.exit(2);
}
const url = path.startsWith('http') ? path : `https://api.appstoreconnect.apple.com${path}`;
const response = await fetch(url, {
  method,
  headers: {
    Authorization: `Bearer ${token()}`,
    ...(bodyFile ? { 'Content-Type': 'application/json' } : {}),
  },
  body: bodyFile ? readFileSync(bodyFile) : undefined,
});
console.error(`${method} ${path} -> ${response.status}`);
const text = await response.text();
process.stdout.write(text ? `${text}\n` : '');
process.exit(response.ok ? 0 : 1);
