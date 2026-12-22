#!/usr/bin/env node
/**
 * Joins the single voice clips into a few pack files, so a first visit downloads tens of files
 * for the voice instead of one per spoken line (1,839 on 2026-12-13).
 *
 *   node scripts/pack-voice.mjs [--public public] [--out <dir>]
 *
 * For each voice folder `public/audio/voice/<voice>/` it writes `public/audio/voice/<voice>.packs/`:
 *   <digit>-<content hash>.pack   the clips whose name starts with that hex digit, end to end
 *   index.json                    { v, packs: [file...], clips: { <clip>: [pack, offset, length] } }
 *
 * The packs go into the install copy; the single clips do not (vite.config.ts) but stay on the
 * server. The service worker cuts a clip out of its pack when the game asks for
 * `audio/voice/<voice>/<clip>.ogg` (public/sw-update.js), so the game code does not know about packs.
 *
 * Grouping by the first digit keeps packs steady between releases: a new or changed line
 * changes one pack, and the others are not downloaded again.
 *
 * The output is made by `npm run build` and is not kept in git.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_VOICE as SETS_BASE, inDefault, readVoiceSets } from './voice-sets.mjs';

export const CLIP_RE = /^([0-9a-f]{8})\.ogg$/;
export const PACK_DIR_SUFFIX = '.packs';
/**
 * The voice every line falls back to (BASE_VOICE in src/core/voicePack.ts). A confirmed voice set that
 * is part of the default voice (scripts/voice-sets.mjs inDefault) wins per line for every child, so a
 * base clip for a line that set has never plays: it is left out of the packs (it stays on the server),
 * and recording lines does not grow the install. A set a grown-up picks instead (a choice) leaves the
 * base packs whole: children on the usual voice still hear every base clip.
 */
export const BASE_VOICE = SETS_BASE;

function clipNames(dir) {
  return readdirSync(dir)
    .map((f) => CLIP_RE.exec(f)?.[1])
    .filter(Boolean)
    .sort();
}

/** Packs one voice folder into `outDir`, leaving out the clips named in `skip`. Returns the index it wrote. */
export function packVoice(clipDir, outDir, skip = new Set()) {
  const clips = clipNames(clipDir).filter((c) => !skip.has(c));
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const index = { v: 1, packs: [], clips: {} };
  for (const digit of '0123456789abcdef') {
    const mine = clips.filter((c) => c[0] === digit);
    if (mine.length === 0) continue;
    const parts = [];
    let offset = 0;
    const at = index.packs.length;
    for (const clip of mine) {
      const bytes = readFileSync(join(clipDir, `${clip}.ogg`));
      parts.push(bytes);
      index.clips[clip] = [at, offset, bytes.length];
      offset += bytes.length;
    }
    const all = Buffer.concat(parts);
    const name = `${digit}-${createHash('sha256').update(all).digest('hex').slice(0, 10)}.pack`;
    writeFileSync(join(outDir, name), all);
    index.packs.push(name);
  }
  writeFileSync(join(outDir, 'index.json'), JSON.stringify(index));
  return index;
}

/**
 * Packs every voice under `<publicDir>/audio/voice`. Returns [{ voice, clips, packs, bytes }]. `sets` are the
 * content/voice files (scripts/voice-sets.mjs readVoiceSets), read from the repo next to `publicDir` by default.
 */
export function packAll(publicDir, sets = readVoiceSets(join(publicDir, '..'))) {
  const root = join(publicDir, 'audio', 'voice');
  if (!existsSync(root)) return [];
  const voices = readdirSync(root).filter((v) => !v.endsWith(PACK_DIR_SUFFIX) && statSync(join(root, v)).isDirectory());
  // The lines a default set recorded: the base voice's clips for them never play.
  const over = new Set(sets.filter((s) => s.voice !== BASE_VOICE && inDefault(s)).map((s) => s.voice));
  const recorded = new Set(voices.filter((v) => over.has(v)).flatMap((v) => clipNames(join(root, v))));
  const done = [];
  for (const voice of voices) {
    const dir = join(root, voice);
    const index = packVoice(dir, join(root, voice + PACK_DIR_SUFFIX), voice === BASE_VOICE ? recorded : new Set());
    const bytes = Object.values(index.clips).reduce((n, c) => n + c[2], 0);
    done.push({ voice, clips: Object.keys(index.clips).length, packs: index.packs.length, bytes });
  }
  return done;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const publicDir = resolve(arg('--public', fileURLToPath(new URL('../public', import.meta.url))));
  for (const r of packAll(publicDir)) {
    console.log(`voice ${r.voice}: ${r.clips} clips in ${r.packs} packs, ${(r.bytes / 1e6).toFixed(1)} MB`);
  }
}
