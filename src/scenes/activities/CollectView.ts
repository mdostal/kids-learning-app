import { guideScale } from '../lantern/guidePortrait';
import Phaser from 'phaser';
import { line, lineGroup } from '../../content';
import { CollectGame, type CollectSetup, type Find } from '../../core/activities/finds/collect';
import { dailyRng, FIELD_START, FINDS_FIELD, type FieldPoint } from '../../core/activities/finds/daily';
import { Palette } from '../../core/palette';
import { Tex } from '../textures';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { tapZone } from './common';
import { thereAndBack } from '../steady';
import { notAnAnswer } from './cueMarks';
import { CUE_OVER } from './listenCue';

export const NUMBER: Record<number, string> = {
  1: line('numbers.1'),
  2: line('numbers.2'),
  3: line('numbers.3'),
  4: line('numbers.4'),
  5: line('numbers.5'),
  6: line('numbers.6'),
  7: line('numbers.7'),
  8: line('numbers.8'),
  9: line('numbers.9'),
  10: line('numbers.10'),
  11: line('numbers.11'),
  12: line('numbers.12'),
  13: line('numbers.13'),
  14: line('numbers.14'),
  15: line('numbers.15'),
  16: line('numbers.16'),
  17: line('numbers.17'),
  18: line('numbers.18'),
  19: line('numbers.19'),
  20: line('numbers.20'),
};

/** The bins column, right of the field (plan section 4: a picture checklist of what is left). */
export const BIN_COLUMN = { left: 880, right: 1110, top: FINDS_FIELD.top, bottom: FINDS_FIELD.bottom, gap: 14 } as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where bin `i` of `n` sits (a card in the right column). */
export function binRect(i: number, n: number, tall = false): Rect {
  const c = BIN_COLUMN;
  const room = (c.bottom - c.top - (n - 1) * c.gap) / n;
  const h = tall ? room : Math.min(260, room);
  return { x: c.left, y: c.top + i * (h + c.gap), w: c.right - c.left, h };
}

type Piece = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;

/** Scale an image so its longer side is `size` px. */
export function fit<T extends Phaser.GameObjects.Image>(img: T, size: number): T {
  return img.setScale(size / Math.max(img.width, img.height));
}

/** What one walk-and-collect activity draws and says; the engine (CollectView) does the rest. */
export interface CollectSpec<K extends string> {
  setup: CollectSetup<K>;
  /** The field's ground, and a softer color for the patches drawn on it. */
  ground: number;
  patch: number;
  /** Draw an item centred on (0, 0), its longer side about `size` px. */
  item(kind: K, look: number, size: number): Piece[];
  /** Draw the picture of a bin in its card (the slots for what it holds are drawn by the engine). */
  binArt(i: number, art: Rect): void;
  /** Where the items a bin holds land, one point per unit of `need` (default: dots in rows under the art). */
  slots?(i: number, card: Rect): FieldPoint[];
  /** Dots per row in the default slots (5: count in fives). */
  perRow?: number;
  /** The cards fill the whole column (the corn family picture). */
  tall?: boolean;
  /** How big an item shows once it is in its bin (default 36), and whether its slot gets a dot (default true). */
  slotSize?: number;
  slotDots?: boolean;
  /** What Nubbin says to start. */
  intro: string[];
  /** In turn: what to say when bin `i` becomes the one to fill (the guide button repeats the last line). */
  ask?(i: number): string[];
  /** The hint for a wrong tap (in turn: `want` is the bin's kind; sort: the wrong basket for `held`), one line or a few said in a row. */
  hint(f: Find<K>, want: K | undefined): string | readonly string[];
  /** Say the bin's count after each right item. */
  count?: boolean;
  /** Extra lines after a right item (the dreidel letter's meaning). */
  afterRight?(f: Find<K>): string[];
  done: string;
  /** Which "My finds" shelf item a collected find is (src/core/finds.ts); null for none. */
  shelf(f: Find<K>): string | null;
  /** Called after the panel is built (the corn picture hides itself here). */
  ready?(view: CollectView<K>): void;
  /** A tap on bin `i` in the in-turn style (the corn picture peeks). */
  binTap?(i: number): void;
  /** In turn: every bin shares one card (the firefly jar, the row of shells); the slots run across it in bin order. */
  shared?: boolean;
  /** Draw on the field, behind the items (the tide pools). */
  field?(): void;
  /** Spot, don't take: the item stays where it is, faded, and a little picture of it goes in the bin (the tide pools' field book). */
  photo?: boolean;
  /** After the last item, instead of finishing: the spec asks one more thing, then calls `finish` (which pool had the most). */
  finale?(finish: () => void): void;
  /** The finale asks something more, so the last item is not yet the end of the game: the "all done" cue waits for the finale's own answer. */
  finaleAsks?: boolean;
}

const ITEM_SIZE = 92;
const MINI_SIZE = 36;
/** Nubbin walks this many design pixels a second. */
const WALK_SPEED = 950;
const NUBBIN_SCALE = 0.55;

/**
 * The walk-and-collect engine (plan section 4, story K1). Items lie around a
 * field at today's spots (daily spawn seed); the child taps one, Nubbin walks
 * over, and it flies into its bin. Each bin is a card on the right with a dot
 * for every item it still needs. In the sort style Nubbin carries the item
 * until the child taps a basket.
 */
export class CollectView<K extends string> implements ActivityView {
  readonly game: CollectGame<K>;
  readonly cards: Rect[];
  private readonly pieces = new Map<number, Phaser.GameObjects.Container>();
  private readonly zones = new Map<number, Phaser.GameObjects.Zone>();
  private readonly covers = new Map<number, Phaser.GameObjects.Image>();
  private readonly frames: Phaser.GameObjects.Graphics[] = [];
  private readonly slotPts: FieldPoint[][] = [];
  private readonly nubbin: Phaser.GameObjects.Image;
  private carrying: Phaser.GameObjects.Container | null = null;

  constructor(
    readonly s: ActivityScene,
    readonly spec: CollectSpec<K>,
  ) {
    this.game = new CollectGame(s.mode, spec.setup, dailyRng(`${s.launch.worldId}/${s.launch.activityId}`));
    this.cards = this.game.bins.map((_, i) => (spec.shared ? binRect(0, 1, spec.tall) : binRect(i, this.game.bins.length, spec.tall)));
    this.drawField();
    spec.field?.();
    if (spec.shared) this.drawSharedCard();
    else this.drawBins();
    for (const f of this.game.finds) this.placeFind(f);
    this.nubbin = s.add.image(FIELD_START.x, FIELD_START.y, Tex.Guide).setOrigin(0.5, 1).setScale(NUBBIN_SCALE * guideScale(s)).setDepth(5).setName('finds-nubbin');
    this.repeat(this.askLines(0));
    this.refresh();
    if (this.s.mode === 'play') this.showNext();
    spec.ready?.(this);
  }

  private get miniSize(): number {
    return this.spec.slotSize ?? MINI_SIZE;
  }

  intro(): string[] {
    return [...this.spec.intro, ...this.askLines(this.game.binIndex)];
  }

  update(): void {
    if (this.carrying) this.carrying.setPosition(this.nubbin.x, this.nubbin.y - 120);
  }

  /**
   * The guide button says the whole ask again, not only its last line: "Find
   * things that rhyme with" matters as much as "dog", and "three" alone does
   * not say which color.
   */
  private repeat(ask: readonly string[]): void {
    if (!ask.length) return;
    this.s.setInstruction(ask[0]);
    this.s.setAsk(ask.slice(1));
    // The same lines are the question on their own, when a later sitting cuts the opening short.
    this.s.setQuestion(ask);
  }

  private askLines(i: number): string[] {
    return this.game.style === 'in-turn' && i < this.game.bins.length ? (this.spec.ask?.(i) ?? []) : [];
  }

  private drawField(): void {
    const f = FINDS_FIELD;
    const g = this.s.add.graphics().setDepth(0);
    g.fillStyle(this.spec.ground, 1).fillRoundedRect(f.left, f.top, f.right - f.left, f.bottom - f.top, 30);
    g.lineStyle(5, Palette.ink, 0.25).strokeRoundedRect(f.left, f.top, f.right - f.left, f.bottom - f.top, 30);
    // A few soft patches so it reads as ground, not a box.
    g.fillStyle(this.spec.patch, 0.6);
    for (const [x, y, w] of [
      [180, 300, 150],
      [520, 280, 190],
      [780, 420, 120],
      [330, 520, 170],
      [640, 610, 200],
      [260, 720, 140],
      [800, 740, 110],
    ])
      g.fillEllipse(x, y, w, w * 0.32);
  }

  private drawBins(): void {
    this.game.bins.forEach((bin, i) => {
      const r = this.cards[i];
      // Card, then its picture (same depth, drawn in order), then the frame and dots above.
      const g = this.s.add.graphics();
      g.fillStyle(Palette.white, 1).fillRoundedRect(r.x, r.y, r.w, r.h, 24);
      const frame = this.s.add.graphics().setDepth(1);
      this.frames.push(frame);
      const pts = this.spec.slots?.(i, r) ?? this.dotSlots(bin.need, r);
      this.slotPts.push(pts);
      const art = this.spec.slots ? r : { ...r, h: r.h - this.dotsHeight(bin.need) };
      this.spec.binArt(i, art);
      const dots = this.s.add.graphics().setDepth(2);
      for (const p of this.spec.slotDots === false ? [] : pts) {
        dots.fillStyle(Palette.snowShade, 1).fillCircle(p.x, p.y, 13);
        dots.lineStyle(3, Palette.ink, 0.6).strokeCircle(p.x, p.y, 13);
      }
      const zone = tapZone(this.s, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, () => this.tapBin(i)).setName(`bin-${i}`);
      // Only a sorting game's baskets are answers. The others show what to find: the question's own picture.
      if (this.game.style !== 'sort') notAnAnswer(zone);
    });
  }

  /** One card for every bin (in turn): its picture, then one row of dots for all the slots, bin by bin. */
  private drawSharedCard(): void {
    const r = this.cards[0];
    const total = this.game.bins.reduce((n, b) => n + b.need, 0);
    this.s.add.graphics().fillStyle(Palette.white, 1).fillRoundedRect(r.x, r.y, r.w, r.h, 24);
    this.frames.push(this.s.add.graphics().setDepth(1));
    const pts = this.spec.slots?.(0, r) ?? this.dotSlots(total, r);
    let k = 0;
    for (const bin of this.game.bins) this.slotPts.push(pts.slice(k, (k += bin.need)));
    this.spec.binArt(0, this.spec.slots ? r : { ...r, h: r.h - this.dotsHeight(total) });
    const dots = this.s.add.graphics().setDepth(2);
    for (const p of this.spec.slotDots === false ? [] : pts) {
      dots.fillStyle(Palette.snowShade, 1).fillCircle(p.x, p.y, 13);
      dots.lineStyle(3, Palette.ink, 0.6).strokeCircle(p.x, p.y, 13);
    }
    notAnAnswer(tapZone(this.s, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, () => this.spec.binTap?.(this.game.binIndex)).setName('bin-0'));
  }

  private dotsHeight(need: number): number {
    return Math.ceil(need / (this.spec.perRow ?? 6)) * 36 + 14;
  }

  private dotSlots(need: number, r: Rect): FieldPoint[] {
    const per = this.spec.perRow ?? 6;
    const rows = Math.ceil(need / per);
    const top = r.y + r.h - this.dotsHeight(need) + 18;
    return Array.from({ length: need }, (_, k) => {
      const row = Math.floor(k / per);
      const inRow = row === rows - 1 ? need - row * per : per;
      const col = k % per;
      return { x: r.x + r.w / 2 + (col - (inRow - 1) / 2) * 34, y: top + row * 36 };
    });
  }

  private placeFind(f: Find<K>): void {
    const y = f.peek ? f.at.y - 16 : f.at.y;
    const c = this.s.add.container(f.at.x, y, this.spec.item(f.kind, f.look, ITEM_SIZE)).setDepth(2);
    c.setScale(0);
    this.s.tweens.add({ targets: c, scale: 1, duration: 280, delay: f.id * 40, ease: 'Back.easeOut' });
    this.pieces.set(f.id, c);
    // Peeking: half behind a bush, so only the top shows.
    if (f.peek) this.covers.set(f.id, this.s.add.image(f.at.x, f.at.y + 34, Tex.Bush).setScale(0.8).setDepth(3));
    this.zones.set(f.id, tapZone(this.s, f.at.x, f.at.y, 116, 116, () => this.tapFind(f)).setName(`find-${f.id}`));
  }

  /** Nubbin walks to stand beside a point, then `then` runs. Taps wait meanwhile. */
  private walkTo(p: FieldPoint, then: () => void): void {
    const to = { x: Phaser.Math.Clamp(p.x - 60, FINDS_FIELD.left + 40, FINDS_FIELD.right - 40), y: Phaser.Math.Clamp(p.y + 60, FINDS_FIELD.top + 100, FINDS_FIELD.bottom - 4) };
    const d = Phaser.Math.Distance.Between(this.nubbin.x, this.nubbin.y, to.x, to.y);
    this.nubbin.setFlipX(to.x < this.nubbin.x);
    this.s.locked = true;
    this.s.tweens.add({
      targets: this.nubbin,
      x: to.x,
      y: to.y,
      duration: Math.max(120, (d / WALK_SPEED) * 1000),
      ease: 'Sine.easeInOut',
      onComplete: () => {
        if (!this.game.done) this.s.locked = false;
        then();
      },
    });
    // A little bounce in the step.
    thereAndBack(this.s, this.nubbin, { scaleY: NUBBIN_SCALE * guideScale(this.s) * 0.94 }, { duration: 110, repeat: Math.max(0, Math.round(d / 120) - 1) });
  }

  private tapFind(f: Find<K>): void {
    if (this.s.locked || this.game.done || this.game.isTaken(f.id)) return;
    // Retire the answer as soon as the walk starts. Repeating a tap at its old
    // position can hit the new reward star and skip the closing narration.
    this.s.clearTarget();
    this.walkTo(f.at, () => (this.game.style === 'sort' ? this.pickUp(f) : this.take(f)));
  }

  private tapBin(i: number): void {
    if (this.game.style === 'in-turn') {
      this.spec.binTap?.(i);
      return;
    }
    if (this.s.locked || !this.game.held) return;
    const f = this.game.held;
    const out = this.game.drop(i);
    // The answer is the thing carried and the basket: another thing in this basket is another answer.
    this.s.feedback(out, { answer: `${f.id}>${i}`, say: this.spec.hint(f, undefined), show: () => this.showNext() }, this.spec.finaleAsks === true);
    if (out.verdict === 'wrong') this.s.shake(this.frames[i]);
    if (out.verdict !== 'right') return;
    const c = this.carrying!;
    this.carrying = null;
    this.landed(f, i, c, out.roundDone, out.done);
  }

  /** In turn: the rules decide; right flies to the bin, wrong hops and stays. */
  private take(f: Find<K>): void {
    const i = this.game.binIndex;
    const want = this.game.bin?.kind;
    const out = this.game.collect(f.id);
    this.s.feedback(out, { say: this.spec.hint(f, want), show: () => this.showNext() }, this.spec.finaleAsks === true);
    const c = this.pieces.get(f.id)!;
    if (out.verdict === 'wrong') {
      this.refresh();
      this.s.shake(c);
      this.s.showGuideRing();
      return;
    }
    if (out.verdict !== 'right') return;
    this.landed(f, i, c, out.roundDone, out.done);
  }

  /** Sort: Nubbin picks it up and carries it (one held at a time; the last one goes back). */
  private pickUp(f: Find<K>): void {
    const before = this.carrying;
    const prev = this.game.held;
    if (!this.game.pick(f.id)) return;
    if (before && prev) {
      before.setDepth(2);
      this.s.tweens.add({ targets: before, x: prev.at.x, y: prev.peek ? prev.at.y - 16 : prev.at.y, duration: 250 });
      this.zones.get(prev.id)?.setInteractive();
    }
    const c = this.pieces.get(f.id)!;
    // The thing carried is what the question is about: over the listening cue's curtains, wherever she stands with it.
    c.setDepth(CUE_OVER);
    this.zones.get(f.id)?.disableInteractive();
    this.s.locked = true;
    this.s.tweens.add({
      targets: c,
      x: this.nubbin.x,
      y: this.nubbin.y - 120,
      duration: 220,
      onComplete: () => {
        this.carrying = c;
        this.s.locked = false;
        this.refresh();
      },
    });
    const hint = this.spec.hint(f, undefined);
    // What was picked up is the question ("A red leaf. Where does it go?"): heard before a basket takes it.
    this.s.hear(typeof hint === 'string' ? [hint] : hint);
    this.refresh();
  }

  /** The item flies to its slot in bin `i` and stays there, small. */
  private landed(f: Find<K>, i: number, piece: Phaser.GameObjects.Container, roundDone: boolean, done: boolean): void {
    let c = piece;
    const bin = this.game.bins[i];
    const slot = this.slotPts[i][bin.got - f.value];
    // The first one of its kind also goes on the "My finds" shelf in the sticker book.
    const shelfId = this.spec.shelf(f);
    if (shelfId) this.s.svc.progress.addFind(shelfId);
    this.zones.get(f.id)?.destroy();
    this.zones.delete(f.id);
    const cover = this.covers.get(f.id);
    if (cover) this.s.tweens.add({ targets: cover, alpha: 0, duration: 300 });
    if (this.spec.photo) {
      // The creature stays home, a little faded (spotted); its picture flies to the book.
      c.setAlpha(0.45);
      c = this.s.add.container(c.x, c.y, this.spec.item(f.kind, f.look, ITEM_SIZE));
    }
    c.setDepth(10);
    this.s.locked = true;
    this.s.tweens.add({
      targets: c,
      x: slot.x,
      y: slot.y,
      scale: this.miniSize / ITEM_SIZE,
      duration: 420,
      ease: 'Quad.easeInOut',
      onComplete: () => {
        c.setDepth(7);
        // A pair fills two dots: the second one gets its own little copy.
        for (let k = 1; k < f.value; k++) {
          const p = this.slotPts[i][bin.got - f.value + k];
          this.s.add.container(p.x, p.y, this.spec.item(f.kind, f.look, this.miniSize)).setDepth(7);
        }
        this.s.pop(c);
        if (!done) this.s.locked = false;
        this.refresh();
      },
    });
    const lines = [...(this.spec.count ? [NUMBER[bin.got]] : []), ...(this.spec.afterRight?.(f) ?? [])];
    if (done) {
      this.s.clearTarget();
      const finish = () => this.s.finish(this.spec.done);
      const finale = this.spec.finale;
      this.sayAll(lines, finale ? () => finale(finish) : finish);
      return;
    }
    if (!roundDone) {
      if (lines.length) this.sayAll(lines, () => {});
      return;
    }
    const yes = lineGroup('activity.yes.');
    const ask = this.askLines(this.game.binIndex);
    this.repeat(ask);
    // The next thing to find is a new question: taps wait from the count, through "Yes!", to the end of the ask.
    const before = [...lines, yes[Math.floor(Math.random() * yes.length)]];
    this.s.listen(this.s.sayingTimeOf(before));
    this.sayAll(before, () => this.s.hear(ask));
  }

  /** Say lines one after another, then run `then` (it runs even if a voice never reports the end). */
  private sayAll(ids: string[], then: () => void): void {
    if (ids.length === 0) {
      then();
      return;
    }
    this.s.sayThen(ids[0], () => this.sayAll(ids.slice(1), then));
  }

  /** Where "show me" points: the next item, or the basket for the one Nubbin holds. */
  private nextPoint(): FieldPoint | undefined {
    const n = this.game.next();
    if (!n) return undefined;
    if ('bin' in n) {
      // Nothing to point at when the thing in hand has no basket (the rules say -1): never read past the cards.
      const r = this.cards[n.bin];
      return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    }
    return n.find.at;
  }

  private showNext(): void {
    const p = this.nextPoint();
    if (p) this.s.glow(p.x, p.y, 70);
  }

  /** Redraw the card frames (the bin being filled glows) and tell the tests where the next answer is. */
  private refresh(): void {
    this.frames.forEach((g, i) => {
      const r = this.cards[i];
      const bin = this.game.bins[i];
      const now = this.spec.shared ? !this.game.done : this.game.style === 'in-turn' ? i === this.game.binIndex : bin.got < bin.need;
      g.clear();
      g.lineStyle(now ? 8 : 5, now ? Palette.sunDark : Palette.snowShade, 1).strokeRoundedRect(r.x, r.y, r.w, r.h, 24);
    });
    const p = this.nextPoint();
    if (p) this.s.setTarget(p.x, p.y);
    // With everything found the target is the finale's (the tide pools' last question): this runs when the
    // last item lands, 420 ms after its number was said, and a short word had the question up by then.
    else if (!this.game.done) this.s.clearTarget();
  }
}
