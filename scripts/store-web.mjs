#!/usr/bin/env node
/**
 * Takes the voice pack folders out of a tablet app's copy of the web build.
 *
 *   node scripts/store-web.mjs <public dir>
 *       android/app/src/main/assets/public     after `npx cap sync android`
 *       ios/App/App/public                     after `npx cap sync ios`
 *
 * Why: `npx cap sync` copies the whole of `dist/` into the app. The web install reads the recorded
 * voice from packs (`audio/voice/<voice>.packs/`, scripts/pack-voice.mjs), which its service worker
 * cuts clips out of. The tablet apps run no service worker (src/main.ts): the game asks for
 * `audio/voice/<voice>/<clip>.ogg` and the app hands it that single file from inside itself. So the
 * packs were a second copy of every clip that nothing in the app read: about 27 MB in each store
 * build (measured in Android 1.1.2 (6) and iPad 1.1.2 (1), 2026-12-26).
 *
 * A pack folder is removed only when the single clips of its voice are there to play
 * (`leda.packs` and `leda-later.packs` need `leda/` with clips in it); otherwise it is left and
 * reported, and the script exits 1, so a build can never lose its only copy of a voice.
 *
 * It changes only the folder it is given, never `dist/`. scripts/android-build.sh and
 * scripts/ios-release.sh run it; run it by hand after a `cap sync` done by hand.
 */
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKS = /^(.+?)(-later)?\.packs$/;

function sizeOf(dir) {
  let bytes = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    bytes += e.isDirectory() ? sizeOf(p) : statSync(p).size;
  }
  return bytes;
}

/**
 * Remove the pack folders under `<publicDir>/audio/voice`. Returns `{ removed: [{ name, bytes }],
 * kept: [{ name, why }] }`; `kept` lists pack folders whose voice has no single clips beside them.
 */
export function stripVoicePacks(publicDir) {
  const voiceDir = join(publicDir, 'audio', 'voice');
  const removed = [];
  const kept = [];
  if (!existsSync(voiceDir)) return { removed, kept };
  for (const e of readdirSync(voiceDir, { withFileTypes: true })) {
    const m = e.isDirectory() ? PACKS.exec(e.name) : null;
    if (!m) continue;
    const singles = join(voiceDir, m[1]);
    const hasClips = existsSync(singles) && readdirSync(singles).some((f) => f.endsWith('.ogg'));
    if (!hasClips) {
      kept.push({ name: e.name, why: `no single clips in audio/voice/${m[1]}/` });
      continue;
    }
    const dir = join(voiceDir, e.name);
    removed.push({ name: e.name, bytes: sizeOf(dir) });
    rmSync(dir, { recursive: true });
  }
  return { removed, kept };
}

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

function main(dir) {
  if (!dir || !existsSync(join(dir, 'index.html'))) {
    console.error(`store-web: ${dir ?? '(no folder given)'} is not an app's copy of the web build (no index.html). Run \`npx cap sync <android|ios>\` first.`);
    process.exit(1);
  }
  const { removed, kept } = stripVoicePacks(dir);
  for (const r of removed) console.log(`store-web: removed audio/voice/${r.name} (${mb(r.bytes)})`);
  for (const k of kept) console.error(`store-web: kept audio/voice/${k.name}: ${k.why}`);
  console.log(`store-web: ${removed.length} pack folder(s) removed, ${mb(removed.reduce((n, r) => n + r.bytes, 0))} less in the app`);
  if (kept.length) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv[2]);
