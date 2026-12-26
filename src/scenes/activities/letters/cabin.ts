import Phaser from 'phaser';
import { lineGroup } from '../../../content';
import { LadderStore, SOUNDS, type LadderRecord, type MouthCue } from '../../../core/activities/letters/phonemeLadder';
import { phonemeId } from '../../../core/activities/letters/phonics';
import { Palette } from '../../../core/palette';
import { deviceStore } from '../../../core/sound';
import { markState, services } from '../../../services';
import { screenAt } from '../../hiDpi';
import { tapNudge } from '../../tapNudge';
import type { ActivityScene } from '../ActivityScene';
import { numberStyle } from '../common';
import { drawLetter, drawWord } from './draw';
import { roundBox, sayThenRun } from './kit';
import type { Pt } from './layout';

/*
 * What the Reading Cabin views share (PANT-2636): the child's phonics ladder,
 * a sound's spoken line, the plush mouth card, sound tiles, and the slide
 * track the finger (or the sled) runs along.
 */

const PHONEMES = new Set(lineGroup('letters.phoneme.'));

/**
 * A sound, spoken: the held (".long") or bounced (".bounce") recording when
 * there is one, else the plain phoneme line, else (a digraph or pattern with
 * no line yet) its first letter's sound.
 */
export function cabinSoundLine(id: string): string {
  const base = phonemeId(id.replace('_', ''));
  for (const v of [`${base}.long`, `${base}.bounce`, base]) if (PHONEMES.has(v)) return v;
  return phonemeId(id[0]);
}

/** The child playing now and their ladder; save() after every answer so the next sitting picks up here. */
export class CabinLadder {
  readonly rec: LadderRecord;
  private readonly store = new LadderStore(deviceStore());
  private readonly child: string;

  constructor(s: ActivityScene) {
    this.child = services(s).progress.childId;
    this.rec = this.store.load(this.child);
  }

  save(): void {
    this.store.save(this.child, this.rec);
  }
}

const MOUTHS = new Map(SOUNDS.map((x) => [x.id, x.mouth]));
const GRAPHEMES = new Map(SOUNDS.map((x) => [x.id, x.grapheme]));

export const mouthOf = (id: string): MouthCue => MOUTHS.get(id) ?? 'wide-open';
export const graphemeOf = (id: string): string => GRAPHEMES.get(id) ?? id;

/** The lips' shape for each mouth cue: width, height (open), teeth showing, tongue showing, rounded. */
const SHAPES: Record<MouthCue, { w: number; h: number; teeth?: boolean; tongue?: 'tip' | 'out' | 'back'; round?: boolean }> = {
  'smile-teeth': { w: 150, h: 34, teeth: true },
  'wide-open': { w: 120, h: 100 },
  'tongue-tip': { w: 120, h: 60, tongue: 'tip' },
  'lips-pop': { w: 110, h: 14 },
  'small-smile': { w: 130, h: 36 },
  'tongue-hum': { w: 110, h: 40, tongue: 'tip' },
  'lips-hum': { w: 120, h: 8 },
  round: { w: 70, h: 70, round: true },
  'back-tongue': { w: 110, h: 70, tongue: 'back' },
  'lip-bite': { w: 130, h: 30, teeth: true },
  'tongue-out': { w: 120, h: 50, tongue: 'out' },
  'lips-push': { w: 60, h: 50, round: true },
};

/** The plush mouth card (plan section 3, "Mouth cues"), drawn around (0, 0) at size w by h. */
export function drawMouth(g: Phaser.GameObjects.Graphics, cue: MouthCue, w: number, h: number): void {
  g.clear();
  roundBox(g, 0, 0, w, h, Palette.cream, Palette.woodDark, 36);
  const k = Math.min(w, h) / 240;
  // A soft cheek either side.
  g.fillStyle(Palette.cheek, 0.6).fillCircle(-80 * k, -50 * k, 20 * k).fillCircle(80 * k, -50 * k, 20 * k);
  const m = SHAPES[cue];
  const mw = m.w * k;
  const mh = Math.max(8, m.h) * k;
  // Lips, then the open mouth inside them.
  g.fillStyle(Palette.coral, 1);
  if (m.round) g.fillEllipse(0, 20 * k, mw + 30 * k, mh + 30 * k);
  else g.fillRoundedRect(-mw / 2 - 14 * k, 20 * k - mh / 2 - 14 * k, mw + 28 * k, mh + 28 * k, Math.min(30 * k, (mh + 28 * k) / 2));
  if (m.h > 10) {
    g.fillStyle(Palette.berry, 1);
    if (m.round) g.fillEllipse(0, 20 * k, mw, mh);
    else g.fillRoundedRect(-mw / 2, 20 * k - mh / 2, mw, mh, Math.min(20 * k, mh / 2));
  }
  if (m.teeth) g.fillStyle(Palette.white, 1).fillRect(-mw / 2 + 8 * k, 20 * k - mh / 2, mw - 16 * k, Math.min(16 * k, mh / 2));
  g.fillStyle(Palette.cheek, 1);
  if (m.tongue === 'tip') g.fillEllipse(0, 20 * k - mh / 2 + 10 * k, 40 * k, 16 * k);
  if (m.tongue === 'back') g.fillEllipse(0, 20 * k + mh / 4, mw * 0.6, mh / 2);
  if (m.tongue === 'out') g.fillEllipse(0, 20 * k + mh / 2 + 6 * k, 46 * k, 30 * k);
}

/** A sound's letters on a tile: a letter is hand-drawn, a pattern ("a-e") is written. */
export function drawGrapheme(s: ActivityScene, g: Phaser.GameObjects.Graphics, id: string, size: number): Phaser.GameObjects.Text | undefined {
  const shown = graphemeOf(id);
  if (/^[a-z]$/.test(shown)) drawLetter(g, shown, 0, 0, size / 140);
  else if (/^[a-z]+$/.test(shown)) drawWord(g, shown, 0, 0, size / (110 * shown.length));
  else return s.add.text(g.x, g.y, shown, numberStyle(Math.round(size * 0.5))).setOrigin(0.5);
  return undefined;
}

/** A reminder of how to play ("slide under the sounds") is said at most this often, and never over a sound. */
export const REMIND_EVERY_MS = 8000;

/**
 * What a slide game says as the finger moves (founder, 2026-12-25: "it just goes slide, slide, slide,
 * slide. Good job"). Each sound is said in full, one after another, in the order the tiles were
 * passed: a fast finger makes the line of sounds longer, it never cuts a sound off with the next one
 * or with an instruction. The word at the end goes on the same line, so a child who races the track
 * still hears "p, i, t. Pit." before anything else happens.
 */
export class SlideVoice {
  private readonly queue: string[] = [];
  private running = false;
  private token = 0;
  private after: (() => void) | null = null;

  /**
   * `saying` is told each sound or word as it begins to be said (the Sound Bench's mouth card follows
   * the voice, not the finger).
   */
  constructor(
    private readonly s: ActivityScene,
    private readonly saying?: (id: string) => void,
  ) {
    // While sounds are queued the guide's "say it again" waits: it would cut a sound in the middle.
    s.voiceBusy = () => this.busy;
  }

  /** Something is being said, or waits to be. */
  get busy(): boolean {
    return this.running || this.queue.length > 0;
  }

  /** Say these after whatever is already waiting. */
  add(ids: readonly string[]): void {
    this.queue.push(...ids);
    markState('slideQueue', this.queue.length);
    if (!this.running) this.next();
  }

  /**
   * The last tile was reached: say `ids` (the word) after the sounds still waiting, and hold the
   * game's taps until all of it has been said. `then` runs when it has.
   */
  finish(ids: readonly string[], then?: () => void): void {
    const waiting = [...this.queue, ...ids];
    this.after = then ?? null;
    this.add(ids);
    this.s.listen(this.s.sayingTimeOf(waiting) + 1500);
  }

  /** Forget what is waiting (a new round, the game closing). What is being said now ends by itself. */
  clear(): void {
    this.queue.length = 0;
    this.token++;
    this.running = false;
    this.after = null;
    markState('slideQueue', 0);
  }

  private next(): void {
    const id = this.queue.shift();
    markState('slideQueue', this.queue.length);
    if (id === undefined) {
      this.running = false;
      const then = this.after;
      this.after = null;
      then?.();
      return;
    }
    this.running = true;
    const token = this.token;
    this.saying?.(id);
    sayThenRun(this.s, [id], () => {
      if (token === this.token) this.next();
    });
  }
}

export interface SlideRowOptions {
  /** Tile centres. */
  at: readonly Pt[];
  width: number;
  height: number;
  /** Writes tile i's face (around 0, 0). */
  face: (i: number, g: Phaser.GameObjects.Graphics) => void;
  /** The finger (or the sled) is over tile i. */
  reach: (i: number) => void;
  /** Tile i is too far ahead to be read from where the slide is (SlideTrack.tooFar): it only bobs. */
  tooFar: (i: number) => boolean;
  /** The finger lifted. */
  lift?: () => void;
  /** Texture that rides along under the finger (the sled), if any. */
  rider?: { key: string; width: number; height: number };
  name: string;
}

/**
 * A row of tiles the child slides a finger along, left to right. One touch
 * area covers the row: touching or sliding over a tile reaches it. Tapping
 * tiles one by one works too, so a child who cannot drag yet still reads.
 *
 * The finger has to cross the letters in order. A touch on a tile further along than the slide can
 * reach (the last letter, with nothing read yet) gets a soft bob of that tile and nothing else: no
 * sound is said, nothing lights, nothing is counted against her.
 */
export class SlideRow {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly tiles: Phaser.GameObjects.Graphics[] = [];
  private readonly rider?: Phaser.GameObjects.Image;
  private down = false;
  /** Where the finger was at its last sample of this touch. */
  private lastX: number | null = null;
  /** The tile that bobbed last in this touch, so a finger resting on it does not bob it on every move. */
  private bobbed = -1;

  constructor(
    private readonly s: ActivityScene,
    private readonly o: SlideRowOptions,
  ) {
    o.at.forEach((p, i) => {
      const g = s.add.graphics({ x: p.x, y: p.y });
      roundBox(g, 0, 0, o.width, o.height, Palette.white, Palette.snowShade, 26);
      o.face(i, g);
      this.tiles.push(g);
      this.objects.push(g);
    });
    const first = o.at[0];
    const last = o.at[o.at.length - 1];
    if (o.rider) {
      this.rider = s.add
        .image(first.x - o.width, first.y + o.height / 2 + 10, o.rider.key)
        .setDisplaySize(o.rider.width, o.rider.height)
        .setDepth(5)
        .setName(`rider-${o.name}`); // named for the browser test, which reads where the sled is
      this.objects.push(this.rider);
    }
    // The touch area runs a tile's width past each end, so starting just left of the word counts.
    const left = first.x - o.width;
    const right = last.x + o.width;
    const zone = s.add
      .zone((left + right) / 2, first.y + 20, right - left, o.height + 120)
      .setName(o.name)
      .setInteractive({ useHandCursor: true });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      this.down = true;
      this.lastX = null;
      this.bobbed = -1;
      this.over(screenAt(p).x);
    });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (this.down && p.isDown) this.over(screenAt(p).x);
    });
    const up = () => {
      if (!this.down) return;
      this.down = false;
      this.o.lift?.();
    };
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, up);
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, up);
    this.objects.push(zone);
  }

  private over(x: number): void {
    if (this.s.locked) return;
    // A finger is sampled, not followed: between two samples a fast one has crossed tiles it was never
    // seen on. Every tile between the last sample and this one counts as crossed, in the order of travel,
    // so a real slide over every letter is never short of one.
    const from = this.lastX ?? x;
    this.lastX = x;
    const lo = Math.min(from, x) - this.o.width / 2;
    const hi = Math.max(from, x) + this.o.width / 2;
    const crossed = this.o.at.map((_, i) => i).filter((i) => this.o.at[i].x >= lo && this.o.at[i].x <= hi);
    if (x < from) crossed.reverse();
    for (const i of crossed) this.touch(i);
    // The sled rides under the finger, but only where the slide has got to: with the finger on a letter
    // that is still out of reach it stays where it was, so a touch on the last letter does not park it
    // at the end as if the ride had been made.
    if (this.rider) {
      const far = this.o.at.findIndex((_, i) => this.o.tooFar(i));
      if (far < 0 || x < this.o.at[far].x - this.o.width / 2) {
        this.rider.x = Phaser.Math.Clamp(x, this.o.at[0].x - this.o.width, this.o.at[this.o.at.length - 1].x + this.o.width);
      }
    }
  }

  private touch(i: number): void {
    if (!this.o.tooFar(i)) {
      this.o.reach(i);
      return;
    }
    if (this.bobbed === i) return;
    this.bobbed = i;
    tapNudge(this.s, this.tiles[i], `${this.o.name}-ahead`);
  }

  /** Tiles before `passed` light up (they have been said). */
  light(passed: number): void {
    this.tiles.forEach((g, i) => {
      if (i >= passed || g.getData('lit')) return;
      g.setData('lit', true);
      const glow = this.s.add.graphics({ x: g.x, y: g.y });
      glow.fillStyle(Palette.sun, 0.8).fillRoundedRect(-this.o.width / 2 - 10, -this.o.height / 2 - 10, this.o.width + 20, this.o.height + 20, 30);
      this.s.children.moveBelow(glow, g);
      this.objects.push(glow);
      this.s.pop(g);
    });
    markState('slid', passed);
  }

  destroy(): void {
    this.objects.forEach((o) => o.destroy());
    this.objects.length = 0;
  }
}
