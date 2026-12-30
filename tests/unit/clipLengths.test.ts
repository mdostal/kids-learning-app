import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { CLIP_MS, LINES, VOICE_LAYERS } from '../../src/content';
import { clipLengths, LENGTH_STEP_MS } from '../../src/core/clipLengths';
import { defaultLayers, withVoicePacks } from '../../src/core/voicePack';
// @ts-expect-error a plain .mjs tool with no types
import { fileText, LENGTHS_FILE, measure, STEP_MS } from '../../tools/voice/clip-lengths.mjs';
// @ts-expect-error a plain .mjs tool with no types
import { oggOpusFileMs } from '../../tools/voice/ogg-length.mjs';

/**
 * The game waits for a question as long as the question takes (src/core/listen.ts), from the real
 * length of each clip (content/voice-lengths.json). The file is made by a tool; these checks fail
 * when a clip was added or made again and the tool was not run.
 */
describe('clip lengths', () => {
  it('the file is what the clips say today (run node tools/voice/clip-lengths.mjs after clips change)', () => {
    expect(STEP_MS).toBe(LENGTH_STEP_MS);
    expect(readFileSync(LENGTHS_FILE, 'utf8')).toBe(fileText(measure('.')));
  });

  it('every clip the default voice plays has its real length, to within one step', () => {
    const voiced = withVoicePacks(LINES, defaultLayers(VOICE_LAYERS));
    let clips = 0;
    for (const line of voiced.values()) {
      if (!line.audio || !/^audio\/voice\//.test(line.audio)) continue;
      const ms = CLIP_MS(line.audio);
      expect(ms, `${line.id}: ${line.audio} has no length`).not.toBeNull();
      if (clips++ % 40 !== 0) continue; // the whole file is compared above; here a sample is read again from the clips
      expect(existsSync(`public/${line.audio}`), `${line.id}: public/${line.audio}`).toBe(true);
      const real = oggOpusFileMs(`public/${line.audio}`) as number;
      expect(ms! - real, line.id).toBeGreaterThanOrEqual(0);
      expect(ms! - real, line.id).toBeLessThan(LENGTH_STEP_MS);
    }
    expect(clips).toBeGreaterThan(2000);
  });

  it('anything that is not a measured clip has no length, and a stale set is left out whole', () => {
    expect(CLIP_MS(undefined)).toBeNull();
    expect(CLIP_MS('audio/parent/phoneme-b.ogg')).toBeNull();
    expect(CLIP_MS('audio/voice/leda/zzzzzzzz.ogg')).toBeNull();
    const sets = [{ voice: 'leda', pack: { hashes: ['0000000a', '0000000b'] } }];
    const read = clipLengths(sets, { leda: '0a1c' });
    expect(read('audio/voice/leda/0000000a.ogg')).toBe(10 * LENGTH_STEP_MS);
    expect(read('audio/voice/leda/0000000b.ogg')).toBe((36 + 12) * LENGTH_STEP_MS);
    // One clip more than the file knows: nothing is read from a string that no longer fits.
    expect(clipLengths(sets, { leda: '0a' })('audio/voice/leda/0000000a.ogg')).toBeNull();
  });
});
