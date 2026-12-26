import Phaser from 'phaser';
import { line } from '../../../content';
import { MakeTen } from '../../../core/activities/numbers/sense';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle } from '../common';
import { addPicture, checkMark, Points, sayThenRun } from '../letters/kit';
import { choiceRow, isCalm, numberLine, type ChoiceRow } from './kit';
import { BASKET, basketApple, BEAM_Y, EMPTY_BASKET, HAVE_BASKET, LEAN_MAX, LEAN_PX, PILE_APPLE, pileAt, STAND, WHOLE_BASKET, type Pt } from './layout';
import { pointerTravel } from '../../hiDpi';
import { thereAndBack } from '../../steady';

const SMALL_APPLE = { width: 26, height: 28 };
/** The white card a basket's number stands on (the numbers task). */
const NUMBER_CARD = { w: 96, h: 72 } as const;

interface PileApple {
  img: Phaser.GameObjects.Image;
  home: Pt;
  used: boolean;
}

/**
 * Make five, make ten (MA-07): a balance. The left pan holds the whole (5 or
 * 10 apples); the right pan holds a basket with some apples and an empty
 * basket. Drag apples (or tap them) into the empty basket until the balance
 * is level; the round ends the moment it is, so the child cannot tip it too far.
 * L3 shows numerals only: "7 and what make 10?", tap the number.
 */
export class MakeTenView implements ActivityView {
  private readonly game: MakeTen;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  /** What moves with each pan as the balance leans. */
  private left: Phaser.GameObjects.Container | null = null;
  private right: Phaser.GameObjects.Container | null = null;
  private beam: Phaser.GameObjects.Graphics | null = null;
  private pile: PileApple[] = [];
  private row: ChoiceRow | null = null;
  /** Apples dropped in the empty basket this round. */
  private inBasket = 0;

  constructor(private readonly s: ActivityScene) {
    this.game = new MakeTen(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Image, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y).setDepth(20);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Image) => this.drop(obj));
    s.setInstruction(this.asks()[0]);
    // The guide says the whole question again, not only its first line.
    s.setAsk(this.asks().slice(1));
    this.showRound();
  }

  intro(): string[] {
    return [line('cove.make-ten.intro'), ...this.asks()];
  }

  private asks(): string[] {
    const r = this.game.current;
    if (!r) return [];
    if (r.task === 'numbers') return [numberLine(r.have), line('cove.make-ten.ask')];
    return [r.total === 5 ? line('cove.make-ten.ask.5') : line('cove.make-ten.ask.10')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('balance', `${r.total}:${r.have}`);
    const numerals = r.task === 'numbers';

    // The stand and beam stay put; the pans hang from the beam ends and move up and down.
    const stand = this.s.add.graphics();
    const { post, foot } = STAND;
    stand.fillStyle(Palette.wood, 1).fillRoundedRect(post.x, BEAM_Y, post.width, post.height, 8);
    stand.lineStyle(5, Palette.ink, 1).strokeRoundedRect(post.x, BEAM_Y, post.width, post.height, 8);
    stand.fillStyle(Palette.woodDark, 1).fillRoundedRect(foot.x, foot.y, foot.width, foot.height, 10);
    stand.lineStyle(5, Palette.ink, 1).strokeRoundedRect(foot.x, foot.y, foot.width, foot.height, 10);
    this.beam = this.s.add.graphics();
    this.roundObjects.push(stand, this.beam);

    this.left = this.s.add.container(0, 0, this.pan(WHOLE_BASKET, numerals ? String(r.total) : r.total, 'whole'));
    this.right = this.s.add.container(0, 0, [
      ...this.pan(HAVE_BASKET, numerals ? String(r.have) : r.have, 'have'),
      ...this.pan(EMPTY_BASKET, numerals ? '?' : 0, 'empty'),
    ]);
    this.roundObjects.push(this.left, this.right);

    this.pile = [];
    this.row = null;
    this.inBasket = 0;
    if (numerals) {
      this.row = choiceRow(this.s, r.choices, 'numerals', (k) => this.answer(k));
      this.roundObjects.push(...this.row.objects);
      this.s.setTarget(this.row.at(r.need).x, this.row.at(r.need).y);
    } else {
      for (let i = 0; i < r.pile; i++) {
        const home = pileAt(i);
        const img = addPicture(this.s, Tex.Apple, home.x, home.y, PILE_APPLE.width, PILE_APPLE.height).setName(`pile-apple-${i}`);
        img.setInteractive({ useHandCursor: true, draggable: true });
        const apple = { img, home, used: false };
        img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
          // A tap (not the end of a drag) sends the apple straight to the empty basket.
          if (pointerTravel(p) < 12) this.add(apple);
        });
        this.pile.push(apple);
        this.roundObjects.push(img);
      }
      this.updateTarget();
    }
    this.lean(false);
    this.points.set(this.game.points);
  }

  /** A basket on a pan: apples (pictures) or a numeral. */
  private pan(at: Pt, fill: number | string, name: string): Phaser.GameObjects.GameObject[] {
    const parts: Phaser.GameObjects.GameObject[] = [];
    const g = this.s.add.graphics();
    // Strings from the beam end to the basket.
    g.lineStyle(3, Palette.ink, 1).lineBetween(at.x, BEAM_Y + 10, at.x - BASKET.width / 2 + 10, at.y - BASKET.height / 2 + 10);
    g.lineBetween(at.x, BEAM_Y + 10, at.x + BASKET.width / 2 - 10, at.y - BASKET.height / 2 + 10);
    parts.push(g);
    parts.push(addPicture(this.s, Tex.CollectBasket, at.x, at.y, BASKET.width, BASKET.height).setName(`basket-${name}`));
    if (typeof fill === 'string') {
      // The number stands on a white card on the basket: ink straight on the brown weave was hard to read.
      const card = this.s.add.graphics();
      card.fillStyle(Palette.white, 1).fillRoundedRect(at.x - NUMBER_CARD.w / 2, at.y + 4 - NUMBER_CARD.h / 2, NUMBER_CARD.w, NUMBER_CARD.h, 14);
      card.lineStyle(4, Palette.ink, 1).strokeRoundedRect(at.x - NUMBER_CARD.w / 2, at.y + 4 - NUMBER_CARD.h / 2, NUMBER_CARD.w, NUMBER_CARD.h, 14);
      parts.push(card);
      parts.push(this.s.add.text(at.x, at.y + 4, fill, numberStyle(58)).setOrigin(0.5).setName(`basket-${name}-number`));
    } else {
      for (let k = 0; k < fill; k++) {
        const p = basketApple(at, k, fill);
        parts.push(addPicture(this.s, Tex.Apple, p.x, p.y, SMALL_APPLE.width, SMALL_APPLE.height));
      }
    }
    return parts;
  }

  /** Tip the balance to match the apples: the heavier side goes down. */
  private lean(animate = true): void {
    const r = this.game.current;
    const d = Math.max(-LEAN_MAX, Math.min(LEAN_MAX, this.game.lean)) * LEAN_PX;
    markState('lean', String(this.game.lean));
    const ly = -d;
    const ry = d;
    this.drawBeam(ly, ry);
    if (!r || !this.left || !this.right) return;
    if (!animate || isCalm(this.s)) {
      this.left.setY(ly);
      this.right.setY(ry);
      return;
    }
    this.s.tweens.add({ targets: this.left, y: ly, duration: 300, ease: 'Sine.easeInOut' });
    this.s.tweens.add({ targets: this.right, y: ry, duration: 300, ease: 'Sine.easeInOut' });
  }

  /** Where the empty basket is now (it moves with its pan). */
  private emptyAt(): Pt {
    return { x: EMPTY_BASKET.x, y: EMPTY_BASKET.y + (this.right?.y ?? 0) };
  }

  private drop(obj: Phaser.GameObjects.Image): void {
    const apple = this.pile.find((a) => a.img === obj);
    if (!apple || apple.used || this.s.locked) return;
    const at = this.emptyAt();
    if (Math.abs(obj.x - at.x) < BASKET.width / 2 + 30 && Math.abs(obj.y - at.y) < BASKET.height / 2 + 40) this.add(apple);
    else this.goHome(apple);
  }

  private goHome(apple: PileApple): void {
    this.s.tweens.add({ targets: apple.img, x: apple.home.x, y: apple.home.y, duration: 220, ease: 'Quad.easeOut', onComplete: () => apple.img.setDepth(0) });
  }

  private add(apple: PileApple): void {
    if (this.s.locked || apple.used) return;
    const r = this.game.current;
    if (!r) return;
    const out = this.game.add();
    if (out.verdict === 'ignored') return;
    this.s.feedback(out, {
      say: line('cove.make-ten.again'),
      show: () => {
        const at = this.emptyAt();
        this.s.glow(at.x, at.y, BASKET.width / 2 + 10);
      },
    });
    if (out.verdict === 'wrong') {
      // Not reachable in play (the round ends when level); kept so a stray extra apple rolls back.
      const d = Math.min(LEAN_MAX, this.game.lean + 1) * LEAN_PX;
      if (this.left && this.right && !isCalm(this.s)) {
        thereAndBack(this.s, this.left, { y: -d }, { duration: 200, ease: 'Sine.easeInOut' });
        thereAndBack(this.s, this.right, { y: d }, { duration: 200, ease: 'Sine.easeInOut' });
      }
      this.goHome(apple);
      this.s.time.delayedCall(240, () => this.s.shake(apple.img));
      return;
    }
    apple.used = true;
    apple.img.disableInteractive();
    // The apple drops into the empty basket and rides with the pan from now on.
    const spot = basketApple(EMPTY_BASKET, this.inBasket++, r.need);
    const target = { x: spot.x, y: spot.y + (this.right?.y ?? 0) };
    this.s.tweens.add({
      targets: apple.img,
      x: target.x,
      y: target.y,
      scale: apple.img.scale * (SMALL_APPLE.width / PILE_APPLE.width),
      duration: 260,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!apple.img.active || !this.right) return;
        this.right.add(apple.img);
        apple.img.setPosition(spot.x, spot.y).setDepth(0);
      },
    });
    if (!out.roundDone) {
      this.lean();
      this.updateTarget();
      return;
    }
    this.finishRound(out.done, r.need, this.emptyAt());
    // The round's apples are all in: level.
    const left = this.left;
    const right = this.right;
    if (left && right) {
      if (isCalm(this.s)) {
        left.setY(0);
        right.setY(0);
      } else {
        this.s.tweens.add({ targets: [left, right], y: 0, duration: 300, ease: 'Sine.easeInOut' });
      }
    }
    this.drawBeam(0, 0);
    markState('lean', '0');
  }

  /** The beam from the left pan's string to the right pan's, through the post. */
  private drawBeam(ly: number, ry: number): void {
    const beam = this.beam;
    if (!beam) return;
    const rightX = (HAVE_BASKET.x + EMPTY_BASKET.x) / 2;
    beam.clear();
    beam.lineStyle(14, Palette.ink, 1).lineBetween(WHOLE_BASKET.x, BEAM_Y + ly, rightX, BEAM_Y + ry);
    beam.lineStyle(8, Palette.gold, 1).lineBetween(WHOLE_BASKET.x, BEAM_Y + ly, rightX, BEAM_Y + ry);
    beam.fillStyle(Palette.sun, 1).fillCircle(590, BEAM_Y, 14);
    beam.lineStyle(4, Palette.ink, 1).strokeCircle(590, BEAM_Y, 14);
  }

  private answer(k: number): void {
    if (this.s.locked || !this.row) return;
    const r = this.game.current;
    if (!r) return;
    const row = this.row;
    const out = this.game.answer(k);
    this.s.feedback(out, {
      say: line('cove.make-ten.again'),
      show: () => {
        const at = row.at(r.need);
        this.s.glow(at.x, at.y, 90);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(row.button(k));
    if (out.verdict !== 'right') return;
    this.s.pop(row.button(k));
    this.finishRound(out.done, r.need, row.at(k));
  }

  private finishRound(done: boolean, need: number, at: Pt): void {
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    checkMark(this.s, at.x, at.y);
    sayThenRun(this.s, [numberLine(need)], () => {
      if (done) {
        this.s.finish(line('cove.make-ten.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(900, () => {
        this.s.locked = false;
        this.showRound();
        const asks = this.asks();
        this.s.setInstruction(asks[0]);
        this.s.setAsk(asks.slice(1));
        this.s.sayChain(asks);
      });
    });
  }

  /** For the e2e tests: an apple still on the sand (a tap sends it to the basket). */
  private updateTarget(): void {
    const next = this.pile.find((a) => !a.used);
    if (next) this.s.setTarget(next.home.x, next.home.y);
  }
}
