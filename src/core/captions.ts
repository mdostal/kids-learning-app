/**
 * Captions: the words of every spoken line, shown in the top bar's free
 * middle with a sound-wave mark (ui-redo slice 5, design discussion Q2, Q12).
 *
 * For a child who can't hear, and for a tablet that is muted (a deaf child's
 * tablet often is). They show when a grown-up switched on "Show words when
 * the guide talks" (`child.captions`), and always while the sound is off. The
 * caption is the line's own text: nothing is fetched and nothing is stored.
 *
 * Plain TypeScript, no Phaser and no DOM (tests/unit/captions.test.ts).
 */
import { ACTIVITY_NAME, GROWN_UP_CORNER, HUD, HUD_SIZE, type Box } from './layout';

/** Whether captions show: the grown-ups' switch is on, or the sound is off. */
export function captionsOn(opts: { captions?: boolean; muted: boolean }): boolean {
  return opts.muted || opts.captions === true;
}

/**
 * The caption bubble's box: the top bar's free middle, from past the map
 * button to short of the grown-ups' corner, under the top edge. Three lines
 * of 22 px text fit, and the longest line the game says (110 characters)
 * takes three.
 */
export const CAPTION = (() => {
  const left = HUD.map.x + HUD_SIZE.map.hit / 2 + 24;
  const right = GROWN_UP_CORNER.left - 20;
  return {
    box: { left, top: 16, right, bottom: 120 } satisfies Box,
    /** The text's size and how many characters fit on one line of the bubble (about 11 px a character, bold 22 px). */
    font: 22,
    perLine: Math.floor((right - left - 92) / 11),
    maxLines: 3,
    /** The sound-wave mark at the bubble's left. */
    wave: 44,
    /** While a game is open its name plate has the bar's middle: the bubble's top sits this far down, just under the plate. */
    underPlateTop: ACTIVITY_NAME.y + ACTIVITY_NAME.height / 2 + 12,
  } as const;
})();

/** A caption a screen this size holds at once: the longest the bubble shows in one go. */
export const CAPTION_MAX_CHARS = CAPTION.perLine * CAPTION.maxLines;

/**
 * Split a long line into pieces the bubble can show one after another, at
 * sentence ends when it can and between words otherwise. Every line the game
 * says today fits in one piece; the split is the backstop for a longer one.
 */
export function captionChunks(text: string, max = CAPTION_MAX_CHARS): string[] {
  const words = text.replace(/\s+/g, ' ').trim();
  if (words.length <= max) return words ? [words] : [];
  const sentences = words.match(/[^.!?]+[.!?]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [words];
  const out: string[] = [];
  let cur = '';
  const push = () => {
    if (cur) out.push(cur);
    cur = '';
  };
  for (const s of sentences) {
    if (s.length > max) {
      push();
      for (const w of s.split(' ')) {
        if (cur && cur.length + 1 + w.length > max) push();
        cur = cur ? `${cur} ${w}` : w;
      }
      push();
      continue;
    }
    if (cur && cur.length + 1 + s.length > max) push();
    cur = cur ? `${cur} ${s}` : s;
  }
  push();
  return out;
}

/** About how long the guide takes to say `text` (the placeholder voice reads about 14 characters a second). */
export function speakMs(text: string): number {
  return Math.round(400 + (text.length / 14) * 1000);
}

/**
 * How long a caption stays up with no voice to follow (muted): long enough
 * for a grown-up to read it to a child, about as long as the guide would take
 * to say it, and never under 2 s or over 9 s.
 */
export function holdMs(text: string): number {
  return Math.min(9000, Math.max(2000, speakMs(text) + 800));
}

/** The shortest time a caption shows even when the voice is quicker (a short "Yes!" still gets a moment). */
export function minMs(text: string): number {
  return Math.min(5000, Math.max(1600, 900 + text.length * 30));
}

/**
 * When a caption goes away: `start` is when it showed; `spokenEnd` is when
 * the voice finished (null while it still talks, undefined when nothing
 * speaks it). A spoken caption stays while the voice talks, then 0.6 s more,
 * and at least `minMs`; an unspoken one stays `holdMs`. Returns null while it
 * must wait for the voice.
 */
export function captionEndsAt(text: string, start: number, spokenEnd?: number | null): number | null {
  if (spokenEnd === undefined) return start + holdMs(text);
  if (spokenEnd === null) return null;
  return Math.max(spokenEnd + 600, start + minMs(text));
}

/**
 * Show the pieces of a long caption one after another: each gets a share of
 * the time it takes to say (by its length), and the last stays until the
 * caption ends. Returns the offsets (ms after the start) each piece shows at.
 */
export function chunkTimes(chunks: readonly string[]): number[] {
  const total = chunks.reduce((n, c) => n + c.length, 0) || 1;
  const all = speakMs(chunks.join(' '));
  const at: number[] = [];
  let t = 0;
  for (const c of chunks) {
    at.push(Math.round(t));
    t += (c.length / total) * all;
  }
  return at;
}

/**
 * Where the bubble goes. A game's own name plate sits in the top bar's middle
 * while the game is open, so the bubble moves down to just under the plate
 * rather than covering it (and moves back up when the game closes).
 */
export function captionPlace(opts: { plate: boolean }): 'bar' | 'under-plate' {
  return opts.plate ? 'under-plate' : 'bar';
}
