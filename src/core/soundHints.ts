/**
 * Sound hints (founder, 2026-12-20): "most of the letters and things need a hint option and me to read
 * something like: This letter makes a <h sound> sound like in hat, happy, or heart ... a little pop up
 * that has images and shows them and they get highlighted or move as I read it."
 *
 * content/lines/hints.json holds, per sound of the phonics set, the hint line he reads
 * (`hints.<sound>`) with its example words, and the optional "Sounds, three times" line
 * (`hints.three.<sound>`, like the Phonicademy pack). Only the Voice Studio uses them so far; the hint
 * card in the game comes later. They are never read by the device voice (src/core/lines.ts
 * isBareSoundText): "/h/" is for a person to say. Pure data, no DOM.
 */
import hintsFile from '../../content/lines/hints.json';

export const HINT_PREFIX = 'hints.';
export const HINT_THREE_PREFIX = 'hints.three.';

export interface SoundHint {
  /** The phonics guide's sound id (src/core/phoneticGuide.ts): "h", "a_e", "th.voiced". */
  readonly sound: string;
  /** The hint line: "hints.h", "hints.a-e". */
  readonly lineId: string;
  /** Its "three times" line: "hints.three.h". */
  readonly threeId: string;
  /** The letters the child is looking at ("a-e", "ck"). */
  readonly spelling: string;
  /** The sound as written in the line ("/h/", "/ā/"). */
  readonly show: string;
  /** A sound you can hold (said once, held), or a quick one (said three times with a gap). */
  readonly hold: boolean;
  /** The example words, in the order they are said (one picture each on the hint card). */
  readonly words: readonly string[];
  readonly text: string;
}

interface HintEntry {
  text: string;
  sound?: string;
  spelling?: string;
  show?: string;
  hold?: boolean;
  words?: string[];
}

const ENTRIES = (hintsFile as unknown as { lines: Record<string, HintEntry> }).lines;

/** Every sound hint, in teaching order (the order of content/lines/hints.json). */
export const SOUND_HINTS: readonly SoundHint[] = Object.entries(ENTRIES)
  .filter(([key, e]) => !key.startsWith('three.') && Array.isArray(e.words))
  .map(([key, e]) => ({
    sound: e.sound ?? key,
    lineId: `${HINT_PREFIX}${key}`,
    threeId: `${HINT_THREE_PREFIX}${key}`,
    spelling: e.spelling ?? key,
    show: e.show ?? '',
    hold: e.hold === true,
    words: e.words ?? [],
    text: e.text,
  }));

const BY_LINE = new Map(SOUND_HINTS.map((h) => [h.lineId, h]));

/** A line of the hints file (a hint or a three-times line). */
export const isHintLine = (id: string): boolean => id.startsWith(HINT_PREFIX);

/** The hint a hint line reads (not a three-times line), or undefined. */
export const hintFor = (lineId: string): SoundHint | undefined => BY_LINE.get(lineId);

/** The example words of a hint line, in order; empty for any other line. */
export const hintWords = (lineId: string): readonly string[] => BY_LINE.get(lineId)?.words ?? [];

/** The two groups the Voice Studio shows, each in teaching order. */
export const HINT_GROUPS = [
  { id: 'hint', label: 'Sound hints', ids: SOUND_HINTS.map((h) => h.lineId) },
  { id: 'three', label: 'Sounds, three times', ids: SOUND_HINTS.map((h) => h.threeId) },
] as const;

export type HintGroupId = (typeof HINT_GROUPS)[number]['id'];

// ── Word timing ─────────────────────────────────────────────────────────────

/** When an example word starts in a take, in ms from the start of the saved (trimmed) clip. */
export interface WordTime {
  readonly word: string;
  readonly atMs: number;
}

/** A tap on a word chip while recording: ms since the recording started. */
export interface WordTap {
  readonly index: number;
  readonly atMs: number;
}

/**
 * The taps of a take as word times in the saved clip: the silence cut from the start (`leadMs`) is
 * taken off, so 0 is the clip's first sample; each word once (its last tap), in the order said, held
 * inside the clip. No taps: an empty list (timing is optional).
 */
export function wordTimesFromTaps(words: readonly string[], taps: readonly WordTap[], leadMs: number, durationMs: number): WordTime[] {
  const last = new Map<number, number>();
  for (const t of taps) if (t.index >= 0 && t.index < words.length && Number.isFinite(t.atMs)) last.set(t.index, t.atMs);
  const end = Math.max(0, Math.round(durationMs));
  return [...last.entries()]
    .sort(([a], [b]) => a - b)
    .map(([i, at]) => ({ word: words[i]!, atMs: Math.max(0, Math.min(end, Math.round(at - leadMs))) }));
}

/** Word times as read from a saved take (anything malformed is dropped). */
export function cleanWordTimes(v: unknown): WordTime[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((w): w is WordTime => !!w && typeof (w as WordTime).word === 'string' && typeof (w as WordTime).atMs === 'number' && Number.isFinite((w as WordTime).atMs))
    .map((w) => ({ word: w.word, atMs: w.atMs }));
}
