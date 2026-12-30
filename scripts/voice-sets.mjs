/**
 * The recorded voice sets (content/voice/<name>.json) and what each is for, for the build scripts.
 * The same rules as src/core/voicePack.ts (isConfirmed, inDefault, inInstall), kept in step by
 * tests/unit/voiceSets.test.ts:
 *
 *   - the base voice (Leda) is always confirmed, part of the default voice, and in the install;
 *   - a set marked `confirmed` and `default` speaks over Leda for every child, and is in the install;
 *   - a set marked `install` is in the install; any other set is not (it stays on the server, and a
 *     grown-up can save it for offline when the switch for that is on: src/core/voiceDownload.ts).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The voice every line falls back to (BASE_VOICE in src/core/voicePack.ts). */
export const BASE_VOICE = 'leda';

/**
 * Clips that arrive after the install (content/voice-later.json, `{ <voice>: [clip hash…] }`).
 *
 * The first download has a size limit (scripts/budget.mjs), so a voice's newer clips are packed apart
 * from its install packs, into `audio/voice/<voice>-later.packs/` (scripts/pack-voice.mjs), which is not
 * in the install. The service worker fetches those packs from this same site once the game is saved
 * (public/sw-update.js, asked by src/core/voiceDownload.ts fetchLaterClips), and plays a later clip out
 * of them from then on. Until they have arrived the line is asked from the server for a moment and
 * otherwise spoken by the device, so play never waits. `tools/voice/pack.py --add --later` writes the file.
 */
export const LATER_FILE = 'content/voice-later.json';
/** The name later packs are kept under: no voice set may end with it (LATER_SUFFIX in src/core/voiceDownload.ts). */
export const LATER_SUFFIX = '-later';
export const laterName = (voice) => `${voice}${LATER_SUFFIX}`;

/** content/voice-later.json in `repo`: voice -> Set of clip hashes (empty when there is no file). */
export function readLater(repo) {
  const path = join(repo, LATER_FILE);
  const out = new Map();
  if (!existsSync(path)) return out;
  for (const [voice, hashes] of Object.entries(JSON.parse(readFileSync(path, 'utf8')))) {
    if (Array.isArray(hashes)) out.set(voice, new Set(hashes));
  }
  return out;
}

/** Every content/voice/<name>.json in `repo`: [{ voice: name, pack }], by name. */
export function readVoiceSets(repo) {
  const dir = join(repo, 'content', 'voice');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^[a-z0-9_-]+\.json$/.test(f))
    .sort()
    .map((f) => ({ voice: f.replace(/\.json$/, ''), pack: JSON.parse(readFileSync(join(dir, f), 'utf8')) }));
}

export const isConfirmed = (s) => s.voice === BASE_VOICE || s.pack?.confirmed === true;
export const inDefault = (s) => s.voice === BASE_VOICE || (s.pack?.default === true && isConfirmed(s));
export const inInstall = (s) => inDefault(s) || s.pack?.install === true;

/**
 * Whether a voice folder's clips go in the install. A folder with no content/voice file is the base
 * voice only if it is named so; anything else stays out.
 */
export function installs(voice, sets) {
  if (voice === BASE_VOICE) return true;
  const s = sets.find((x) => x.voice === voice);
  return !!s && inInstall(s);
}
