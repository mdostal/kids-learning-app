/*
 * How long each spoken line really takes: the length of its recorded clip
 * (public/audio/voice/<voice>/<hash of the words>.ogg), read from the file. The dialog part of the
 * check speaks with these lengths, so "was it heard in full" and "how long was the wait" are asked
 * of the real voice and not of a guess. A line with no clip (the device would speak it) takes
 * about as long as its words are long.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VOICE_LAYERS } from '../../../src/content';
import { defaultLayers, textHash } from '../../../src/core/voicePack';

/** The clips' folder. The check is run from the repo's root (npm run, vitest). */
const PUBLIC = join(process.cwd(), 'public');
const memo = new Map<string, number>();

/** The length of an Ogg Opus file in milliseconds, or undefined when it cannot be read as one. */
export function oggMs(file: string): number | undefined {
  const bytes = readFileSync(file);
  const head = bytes.indexOf('OpusHead');
  const last = bytes.lastIndexOf('OggS');
  if (head < 0 || last < 0 || last + 14 > bytes.length) return undefined;
  // Opus counts in 48000ths of a second whatever it was recorded at; the first few are skipped.
  const samples = Number(bytes.readBigInt64LE(last + 6)) - bytes.readUInt16LE(head + 10);
  return samples > 0 ? Math.round(samples / 48) : undefined;
}

/** How long the default voice takes over these words. */
export function clipMs(text: string): number {
  const have = memo.get(text);
  if (have !== undefined) return have;
  let ms: number | undefined;
  for (const layer of defaultLayers(VOICE_LAYERS)) {
    if (!layer.pack.hashes.includes(textHash(text))) continue;
    const file = join(PUBLIC, layer.dir, textHash(text) + '.ogg');
    if (existsSync(file)) ms = oggMs(file);
    if (ms !== undefined) break;
  }
  // No clip: about 16 letters a second, as the recorded lines run.
  ms ??= 600 + text.length * 60;
  memo.set(text, ms);
  return ms;
}
