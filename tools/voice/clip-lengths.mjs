#!/usr/bin/env node
/**
 * How long every recorded clip lasts, written down for the game (content/voice-lengths.json).
 *
 *   node tools/voice/clip-lengths.mjs [--repo .] [--check]
 *
 * The game holds a child's taps while a question is said (src/core/listen.ts) and has to know how
 * long that is, so a clip that never reports its end holds her for the length of the line and a
 * margin, not for a fixed guess. The lengths are read from the clips themselves
 * (tools/voice/ogg-length.mjs) and packed small, because the file is part of the first download:
 * per voice set one string, two base-36 digits a clip in the order of the set's `hashes`
 * (content/voice/<voice>.json), counted in steps of 50 ms (src/core/clipLengths.ts reads it).
 *
 * Run it after any clip is added, made again or removed (tools/voice/pack.py). `--check` writes
 * nothing and exits 1 when the file is out of date; tests/unit/clipLengths.test.ts does the same.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { oggOpusFileMs } from './ogg-length.mjs';

export const LENGTHS_FILE = 'content/voice-lengths.json';
/** One step of the packed lengths, in ms (LENGTH_STEP_MS in src/core/clipLengths.ts). */
export const STEP_MS = 50;
const MOST = 36 * 36 - 1;

/** A length in ms as two base-36 digits of 50 ms steps, rounded up so a wait is never shorter than its clip. */
export const packMs = (ms) => Math.min(MOST, Math.ceil(ms / STEP_MS)).toString(36).padStart(2, '0');

/** What the file should say for the clips in `repo`: `{ <voice>: packed string }`, by voice name. */
export function measure(repo) {
  const out = {};
  const dir = join(repo, 'content', 'voice');
  for (const f of readdirSync(dir).filter((x) => /^[a-z0-9_-]+\.json$/.test(x)).sort()) {
    const voice = f.replace(/\.json$/, '');
    const pack = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    out[voice] = pack.hashes
      .map((h) => {
        const clip = join(repo, 'public', 'audio', 'voice', voice, `${h}.ogg`);
        const ms = existsSync(clip) ? oggOpusFileMs(clip) : null;
        if (ms === null) throw new Error(`${voice}/${h}.ogg: no clip, or not Ogg Opus`);
        return packMs(ms);
      })
      .join('');
  }
  return out;
}

/** The file's text for those lengths. */
export function fileText(lengths) {
  const comment =
    'How long each recorded clip lasts, so a wait for a question lasts as long as the question (src/core/listen.ts). Per voice set: two base-36 digits a clip, in the order of its hashes in content/voice/<voice>.json, in steps of 50 ms. Written by tools/voice/clip-lengths.mjs; run it after clips change.';
  return `${JSON.stringify({ $comment: comment, stepMs: STEP_MS, ...lengths }, null, 1)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const repo = resolve(args.includes('--repo') ? args[args.indexOf('--repo') + 1] : '.');
  const text = fileText(measure(repo));
  const path = join(repo, LENGTHS_FILE);
  const now = existsSync(path) ? readFileSync(path, 'utf8') : '';
  if (args.includes('--check')) {
    if (now !== text) {
      console.error(`${LENGTHS_FILE} is out of date: run node tools/voice/clip-lengths.mjs`);
      process.exit(1);
    }
    console.log(`${LENGTHS_FILE} is up to date`);
  } else {
    if (now !== text) writeFileSync(path, text);
    console.log(`${LENGTHS_FILE}: ${now === text ? 'no change' : 'written'} (${Buffer.byteLength(text)} bytes)`);
  }
}
