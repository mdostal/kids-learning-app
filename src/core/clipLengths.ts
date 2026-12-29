/**
 * How long each recorded clip lasts (content/voice-lengths.json, written by
 * tools/voice/clip-lengths.mjs from the clips themselves).
 *
 * The game holds a child's taps while a question is said (src/core/listen.ts). The wait ends when
 * the voice ends; should a voice never report its end, it ends after the real length of the line
 * and a margin. The file packs the lengths small, because it is part of the first download: per
 * voice set one string, two base-36 digits a clip in the order of the set's hashes, in steps of
 * LENGTH_STEP_MS.
 */

/** One step of the packed lengths, in ms (STEP_MS in tools/voice/clip-lengths.mjs). */
export const LENGTH_STEP_MS = 50;

const CLIP_PATH = /^audio\/voice\/([a-z0-9_-]+)\/([0-9a-f]{8})\.ogg$/;

/** The length in ms of the clip at a line's `audio` path, or null when it is not a clip we measured. */
export type ClipMs = (audio: string | undefined) => number | null;

/**
 * Read the packed lengths. `sets` are the voice sets by name with their hashes in file order
 * (content/voice/<voice>.json); `packed` is content/voice-lengths.json. A set whose string does not
 * fit its hashes is left out, so a stale file gives "not known" and never a wrong length.
 */
export function clipLengths(sets: readonly { voice: string; pack: { hashes: readonly string[] } }[], packed: Readonly<Record<string, unknown>>): ClipMs {
  const byVoice = new Map<string, Map<string, number>>();
  for (const { voice, pack } of sets) {
    const digits = packed[voice];
    if (typeof digits !== 'string' || digits.length !== pack.hashes.length * 2) continue;
    const lengths = new Map<string, number>();
    pack.hashes.forEach((hash, i) => {
      const steps = parseInt(digits.slice(i * 2, i * 2 + 2), 36);
      if (Number.isFinite(steps)) lengths.set(hash, steps * LENGTH_STEP_MS);
    });
    byVoice.set(voice, lengths);
  }
  return (audio) => {
    const m = audio ? CLIP_PATH.exec(audio) : null;
    return m ? (byVoice.get(m[1]!)?.get(m[2]!) ?? null) : null;
  };
}
