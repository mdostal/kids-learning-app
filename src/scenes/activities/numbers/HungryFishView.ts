import Phaser from 'phaser';
import { line } from '../../../content';
import { HungryFish } from '../../../core/activities/numbers/sense';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { addPicture, checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { drawNumber, isCalm, numberLine } from './kit';
import { FISH_CARD, FISH_CARDS, HUNGRY_FISH } from './layout';

type Side = 'left' | 'right';

/**
 * Bigger number (MA-11): two number cards and a hungry fish between them. Tap
 * the bigger number; the fish turns and swims to eat it. On L3 the fish then
 * becomes the sign between the numbers (its open mouth faces the bigger one),
 * and Nubbin says once that this is the sign. There are no "equal" rounds.
 */
export class HungryFishView implements ActivityView {
  private readonly game: HungryFish;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private cards: Partial<Record<Side, Phaser.GameObjects.Container>> = {};
  private fish: Phaser.GameObjects.Image | null = null;
  private saidSigns = false;
  private wiggle: Phaser.Time.TimerEvent | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new HungryFish(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('cove.hungry-fish.intro'));
    s.setQuestion([s.shortAsk]);
    this.showRound();
  }

  intro(): string[] {
    return [line('cove.hungry-fish.intro')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.wiggle?.remove();
    this.wiggle = null;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('pair', `${r.left},${r.right}`);
    const water = this.s.add.graphics();
    water.fillStyle(Palette.portal, 1).fillRoundedRect(90, 280, 1000, 360, 40);
    water.lineStyle(4, Palette.blue, 1);
    for (let x = 140; x < 1060; x += 150) water.lineBetween(x, 600, x + 60, 600);
    this.roundObjects.push(water);
    // Small numbers show their dots under the numeral; bigger ones are numerals only.
    const look = this.game.config.max <= 10 ? 'both' : 'numerals';
    for (const side of ['left', 'right'] as const) {
      const n = r[side];
      const at = FISH_CARDS[side];
      const g = this.s.add.graphics();
      roundBox(g, 0, 0, FISH_CARD.width, FISH_CARD.height, Palette.white, Palette.ink, 28);
      const card = this.s.add.container(at.x, at.y, [g, ...drawNumber(this.s, n, look, FISH_CARD.width, FISH_CARD.height)]).setName(`fish-card-${side}`);
      this.cards[side] = card;
      this.roundObjects.push(card, tapZone(this.s, at.x, at.y, FISH_CARD.width, FISH_CARD.height, () => this.answer(side)).setName(`fish-zone-${side}`));
    }
    this.fish = addPicture(this.s, Tex.HungryFish, HUNGRY_FISH.x, HUNGRY_FISH.y, HUNGRY_FISH.width, HUNGRY_FISH.height).setName('hungry-fish').setDepth(10);
    this.roundObjects.push(this.fish);
    // The fish looks back and forth while it waits.
    const fish = this.fish;
    if (!isCalm(this.s)) this.wiggle = this.s.time.addEvent({ delay: 900, loop: true, callback: () => fish.active && fish.setFlipX(!fish.flipX) });
    this.points.set(this.game.points);
    const right = FISH_CARDS[r.answer];
    this.s.setTarget(right.x, right.y);
  }

  private answer(side: Side): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r || !this.fish) return;
    const out = this.game.answer(side);
    this.s.feedback(out, {
      say: [line('cove.hungry-fish.again'), numberLine(Math.min(r.left, r.right)), numberLine(Math.max(r.left, r.right))],
      show: () => {
        const at = FISH_CARDS[r.answer];
        this.s.glow(at.x, at.y, FISH_CARD.width / 2 + 10);
      },
    });
    const card = this.cards[side];
    if (out.verdict === 'wrong' && card) this.s.shake(card);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.wiggle?.remove();
    this.wiggle = null;
    const fish = this.fish;
    // The fish art faces right; flip it to face the left card.
    fish.setFlipX(side === 'left');
    const at = FISH_CARDS[side];
    const calm = isCalm(this.s);
    const eatX = at.x + (side === 'left' ? 1 : -1) * (FISH_CARD.width / 2 - 10);
    const after = () => {
      if (card) this.s.pop(card);
      checkMark(this.s, at.x, at.y - FISH_CARD.height / 2 - 10);
      const lines = [numberLine(r[side])];
      if (this.game.config.signs) {
        this.showSign(r.left, r.right);
        if (!this.saidSigns) lines.push(line('cove.hungry-fish.signs'));
        this.saidSigns = true;
      }
      sayThenRun(this.s, lines, () => {
        if (out.done) {
          this.s.finish(line('cove.hungry-fish.done'));
          return;
        }
        this.s.praise();
        this.s.time.delayedCall(900, () => {
          this.s.locked = false;
          this.showRound();
          // A new pair: "Which number is bigger?" is heard before a card takes a tap.
          this.s.hear([this.s.shortAsk]);
        });
      });
    };
    if (calm) {
      fish.setX(eatX);
      after();
    } else {
      this.s.tweens.add({ targets: fish, x: eatX, duration: 450, ease: 'Quad.easeIn', onComplete: after });
    }
  }

  /** L3: the fish becomes the sign between the two numbers. */
  private showSign(left: number, right: number): void {
    const fish = this.fish;
    const sign = this.s.add.text(HUNGRY_FISH.x, HUNGRY_FISH.y, left > right ? '>' : '<', numberStyle(150)).setOrigin(0.5).setName('fish-sign').setAlpha(0);
    this.roundObjects.push(sign);
    markState('sign', left > right ? '>' : '<');
    if (isCalm(this.s)) {
      fish?.setVisible(false);
      sign.setAlpha(1);
      return;
    }
    if (fish) this.s.tweens.add({ targets: fish, x: HUNGRY_FISH.x, alpha: 0, duration: 400 });
    this.s.tweens.add({ targets: sign, alpha: 1, duration: 400, delay: 200 });
  }
}
