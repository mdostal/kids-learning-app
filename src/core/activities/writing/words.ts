/**
 * Paper Porch word writing (docs/plan/activities.md 5.2, story K9): whole
 * words, the child's own name, and a greeting card. All three build on the
 * tracing rules (tracing.ts): a word is one item traced stroke by stroke, or
 * written freely on the lines.
 *
 * Free writing never plays a wrong sound: a not-yet attempt shows the model
 * under the child's writing (the hint ladder), and after `tries` not-yet
 * attempts the model writes itself and the item counts anyway (`modelled`),
 * as in WR-12.
 */

import { hasGlyph, type LetterStyle } from '../../letters/strokes';
import { BADGE_NAME, type Badge } from '../../progress';
import { CVC_WORDS, FOUR_WORDS, type Word } from '../letters/words';
import { IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import type { Mode } from '../../progress';
import { LETTER_AT, textWidth } from './geometry';
import { writingLevel } from './levels';
import { letterItem, TraceActivity, type ItemKind, type ModelLook, type TraceItem } from './tracing';
import type { Stroke } from './trace';

/** How wide a word may be drawn, in pixels: inside the panel with room for the lines either side. */
export const WORD_WIDTH = 860;

/** The scale that fits `word` in WORD_WIDTH, never bigger than the level's own. */
export function wordScale(word: string, scale: number, style: LetterStyle = 'print'): number {
  return Math.min(scale, WORD_WIDTH / textWidth(word, style));
}

/** One word item at LETTER_AT, on handwriting lines. */
export function wordItem(word: string, kind: ItemKind, scale: number, model: ModelLook, style: LetterStyle = 'print'): TraceItem {
  return letterItem(word, kind, LETTER_AT, wordScale(word, scale, style), model, true, style);
}

/** How a level writes its word: traced, traced then written once with no model, or written from hearing it. */
export type WriteHow = 'trace' | 'both' | 'free';

/** The items of one word for a level. */
function itemsOf(word: string, how: WriteHow, scale: number, model: ModelLook, style: LetterStyle): TraceItem[] {
  const out: TraceItem[] = [];
  if (how !== 'free') out.push(wordItem(word, 'trace', scale, model, style));
  if (how !== 'trace') out.push(wordItem(word, 'free', scale, model, style));
  return out;
}

/** Tracing with WR-12's free-writing rule: the last not-yet counts once the model has written itself. */
abstract class WordWriting extends TraceActivity {
  protected abstract readonly tries: number;

  override write(strokes: readonly Stroke[]): Outcome {
    const out = super.write(strokes);
    if (out.verdict !== 'wrong' || this.hints.tries < this.tries) return out;
    this.why = null;
    this.modelled = true;
    this.finished++;
    return this.right(true, this.last);
  }

  /** The words written so far: one per word whose last item is finished. */
  get written(): string[] {
    return this.items
      .slice(0, this.finished)
      .filter((it, i) => this.items[i + 1]?.label !== it.label)
      .map((it) => it.label);
  }
}

// WR-18 Write words --------------------------------------------------------------

export const WRITE_LISTS: Record<'cvc' | 'four', readonly Word[]> = { cvc: CVC_WORDS, four: FOUR_WORDS };

/**
 * WR-18: Nubbin says a word and shows its picture; the child writes it and
 * the picture comes to life. L1 trace a 3-letter word; L2 trace it, then
 * write it once with no model; L3 write it from hearing it (the picture
 * shows only once the word is written).
 */
export class WriteWords extends WordWriting {
  readonly config: ReturnType<typeof writingLevel<'write-words'>>;
  protected readonly tries: number;
  /** The words of this play, with their pictures. */
  readonly words: Word[];

  constructor(
    mode: Mode,
    rng: Rng,
    level?: number,
    readonly style: LetterStyle = 'print',
  ) {
    const c = writingLevel('write-words', mode, level);
    const words = shuffle(rng, [...WRITE_LISTS[c.list as 'cvc' | 'four']]).slice(0, c.rounds);
    super(
      mode,
      c,
      words.flatMap((w) => itemsOf(w.word, c.write as WriteHow, c.scale, c.model as ModelLook, style)),
    );
    this.config = c;
    this.tries = c.tries;
    this.words = words;
  }

  /** The word being written now. */
  get word(): Word {
    return this.words.find((w) => w.word === this.item.label) ?? this.words[0];
  }

  /** L3 hides the picture until the word is written. */
  get hearOnly(): boolean {
    return this.config.write === 'free';
  }
}

// WR-19 My name ------------------------------------------------------------------

/** The longest name traced: more letters than this are left off (the banner holds ten). */
export const NAME_MOST = 10;

/**
 * The letters of a name we can draw: its first word, accents taken off
 * (é is written e), then only a to z, capital first. Letters we have no
 * stroke data for are left out. Empty when none are left.
 */
export function nameLetters(raw: string | undefined): string {
  if (!raw) return '';
  const first = raw.trim().split(/[\s'-]+/)[0] ?? '';
  const plain = first
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split('')
    .filter((ch) => /^[a-z]$/.test(ch) && hasGlyph(ch))
    .join('')
    .slice(0, NAME_MOST);
  return plain ? plain[0].toUpperCase() + plain.slice(1) : '';
}

/**
 * The name WR-19 writes for a child: their own (as nameLetters), or, with no
 * name set (or none we can draw), their badge animal's name, and `fromBadge`
 * so the grown-up page can say where to add one.
 */
export function nameFor(child: { name?: string; badge: Badge }): { name: string; fromBadge: boolean } {
  const own = nameLetters(child.name);
  return own ? { name: own, fromBadge: false } : { name: BADGE_NAME[child.badge], fromBadge: true };
}

/**
 * WR-19: the child's name is shown and spoken, and they trace it letter by
 * letter; it goes on a door sign. L1 find the first letter among three, then
 * trace it; L2 trace the whole name; L3 write it with no model, capital first.
 *
 * The name stays on the device: it comes from the child's profile and is
 * only drawn and spoken (docs/decisions.md).
 */
export class MyName extends WordWriting {
  readonly config: ReturnType<typeof writingLevel<'my-name'>>;
  protected readonly tries: number;
  /** L1's three letters to find the first one among (empty once found, and at L2 and L3). */
  choices: string[];

  constructor(
    mode: Mode,
    rng: Rng,
    level: number | undefined,
    readonly name: string,
    readonly style: LetterStyle = 'print',
  ) {
    const c = writingLevel('my-name', mode, level);
    const letters = c.letters === 'first' ? [name[0]] : [...name];
    const kind: ItemKind = c.write === 'free' ? 'free' : 'trace';
    super(
      mode,
      c,
      letters.map((ch) => letterItem(ch, kind, LETTER_AT, c.scale, c.model as ModelLook, true, style)),
    );
    this.config = c;
    this.tries = c.tries;
    if (c.find > 0) {
      const first = name[0];
      const others = shuffle(
        rng,
        'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((ch) => ch !== first),
      ).slice(0, c.find - 1);
      this.choices = shuffle(rng, [first, ...others]);
    } else this.choices = [];
  }

  /** L1 waits for the first letter to be found before the tracing starts. */
  get finding(): boolean {
    return this.choices.length > 0;
  }

  /** L1: tap a letter; the first letter of the name is right. */
  pick(ch: string): Outcome {
    if (!this.finding || !this.choices.includes(ch)) return IGNORED;
    if (ch !== this.name[0]) return this.wrong();
    this.choices = [];
    this.hints.reset();
    return { verdict: 'right', hint: 'none', done: false, roundDone: false };
  }

  override trace(line: Stroke): Outcome {
    return this.finding ? IGNORED : super.trace(line);
  }

  override write(strokes: readonly Stroke[]): Outcome {
    return this.finding ? IGNORED : super.write(strokes);
  }

  /** The letters of the name done so far. */
  get shown(): string {
    return this.name.slice(0, this.finished);
  }
}

// WR-20 Greeting card ------------------------------------------------------------

/** Card fronts: a winter one, flowers, the child's animal, and one per holiday world. */
export const CARD_FRONTS = ['winter', 'flowers', 'animals', 'christmas', 'hanukkah', 'kwanzaa'] as const;
export type CardFront = (typeof CARD_FRONTS)[number];
/** The words a card can say; "name" is the child's own name. */
export const CARD_WORDS = ['love', 'joy', 'hi', 'name'] as const;
export type CardWord = (typeof CARD_WORDS)[number];
/** How many stickers a card holds at most. */
export const CARD_STICKERS = 6;

export type CardStep = 'front' | 'word' | 'write' | 'decorate' | 'saved';

/**
 * WR-20: pick a card front, pick a word (love, joy, hi or your name), write
 * it, add stickers, and save it to My pictures. L1 the word traced; L2
 * written with a tiny model in the corner; L3 free.
 *
 * Writing the word is the activity's point and its star; decorating and
 * saving follow it. Saving a copy outside the app is a grown-up action
 * behind the gate (My pictures in the grown-up area).
 */
export class GreetingCard extends WordWriting {
  readonly config: ReturnType<typeof writingLevel<'greeting-card'>>;
  protected readonly tries: number;
  front: CardFront | null = null;
  word: CardWord | null = null;
  stickers = 0;
  step: CardStep = 'front';

  constructor(
    mode: Mode,
    level: number | undefined,
    /** The child's name as WR-19 writes it (nameFor). */
    readonly name: string,
    readonly style: LetterStyle = 'print',
  ) {
    const c = writingLevel('greeting-card', mode, level);
    // A stand-in until a word is picked.
    super(mode, c, [wordItem('love', c.write === 'free' ? 'free' : 'trace', c.scale, c.model as ModelLook, style)]);
    this.config = c;
    this.tries = c.tries;
  }

  /** The tiny model in the corner (L2). */
  get corner(): boolean {
    return Boolean(this.config.corner);
  }

  /** What the card's word is written as. */
  textOf(word: CardWord): string {
    return word === 'name' ? this.name : word;
  }

  pickFront(f: string): boolean {
    if (this.step !== 'front' || !(CARD_FRONTS as readonly string[]).includes(f)) return false;
    this.front = f as CardFront;
    this.step = 'word';
    return true;
  }

  pickWord(w: string): boolean {
    if (this.step !== 'word' || !(CARD_WORDS as readonly string[]).includes(w)) return false;
    this.word = w as CardWord;
    const c = this.config;
    this.items.splice(0, this.items.length, wordItem(this.textOf(this.word), c.write === 'free' ? 'free' : 'trace', c.scale, c.model as ModelLook, this.style));
    this.step = 'write';
    return true;
  }

  override trace(line: Stroke): Outcome {
    if (this.step !== 'write') return IGNORED;
    return this.after(super.trace(line));
  }

  override write(strokes: readonly Stroke[]): Outcome {
    if (this.step !== 'write') return IGNORED;
    return this.after(super.write(strokes));
  }

  private after(out: Outcome): Outcome {
    if (out.done) this.step = 'decorate';
    return out;
  }

  /** A sticker on the card (up to CARD_STICKERS). */
  addSticker(): boolean {
    if (this.step !== 'decorate' || this.stickers >= CARD_STICKERS) return false;
    this.stickers++;
    return true;
  }

  /** The card is finished and saved. */
  save(): boolean {
    if (this.step !== 'decorate') return false;
    this.step = 'saved';
    return true;
  }
}
