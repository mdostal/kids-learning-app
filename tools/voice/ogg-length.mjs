/**
 * How long an Ogg Opus clip lasts, read from the file itself (no ffmpeg): the last page's granule
 * position is the count of 48 kHz samples up to the end, and the head packet says how many of the
 * first ones are skipped (RFC 7845). Used by tools/voice/clip-lengths.mjs and the unit tests.
 */
import { readFileSync } from 'node:fs';

/** The length of an Ogg Opus file's sound in milliseconds; null when the bytes are not one. */
export function oggOpusMs(bytes) {
  const head = bytes.indexOf('OpusHead');
  if (head < 0 || head + 12 > bytes.length) return null;
  const preSkip = bytes.readUInt16LE(head + 10);
  // The last page: the last "OggS" whose header fits in the file.
  let at = bytes.lastIndexOf('OggS');
  while (at >= 0 && at + 14 > bytes.length) at = bytes.lastIndexOf('OggS', at - 1);
  if (at < 0) return null;
  const granule = Number(bytes.readBigUInt64LE(at + 6));
  if (!Number.isFinite(granule) || granule < preSkip) return null;
  return Math.round(((granule - preSkip) / 48000) * 1000);
}

export const oggOpusFileMs = (path) => oggOpusMs(readFileSync(path));
