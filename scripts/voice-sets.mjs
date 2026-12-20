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
