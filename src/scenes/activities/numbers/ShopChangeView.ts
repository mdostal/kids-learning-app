import Phaser from 'phaser';
import { line } from '../../../content';
import { ShopChange } from '../../../core/activities/numbers/shop';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle } from '../common';
import { addPicture, checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { choiceRow, type ChoiceRow } from './kit';
import { CUSTOMER, PAID_COIN, SHOP_THING, SHOP_THINGS } from './layout';
import { drawCoin, priceLines, SHOP_TOYS } from './shop-kit';

/**
 * Shopkeeper (MA-18): an animal friend brings two things to the counter. Add
 * the prices and tap the total. At L3 the friend pays with a big coin (25 or
 * 50), and the child counts up to it and taps the change.
 */
export class ShopChangeView implements ActivityView {
  private readonly game: ShopChange;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private stepObjects: Phaser.GameObjects.GameObject[] = [];
  private row: ChoiceRow | null = null;
  private toy = 0;

  constructor(private readonly s: ActivityScene) {
    this.game = new ShopChange(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    this.toy = Math.floor(s.rng() * SHOP_TOYS.length);
    s.setInstruction(line('cove.shop-change.intro'));
    this.showRound(false);
  }

  intro(): string[] {
    return [line('cove.shop-change.intro'), ...this.asks()];
  }

  /** "Three cents and four cents. How much for both?" */
  private asks(): string[] {
    const r = this.game.current;
    if (!r) return [];
    if (this.game.step === 1) return [line('cove.shop-change.ask.change')];
    return [...priceLines(r.prices[0]), ...priceLines(r.prices[1]), line('cove.shop-change.ask.total')];
  }

  private showRound(ask: boolean): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('prices', r.prices.join('+'));
    const g = this.s.add.graphics();
    // The shop counter runs under the friend and the two things.
    roundBox(g, 590, 520, 1040, 70, Palette.wood, Palette.ink, 20);
    roundBox(g, CUSTOMER.x, CUSTOMER.y, CUSTOMER.width + 30, CUSTOMER.height + 30, Palette.cream, Palette.ink, 30);
    SHOP_THINGS.forEach((at) => {
      g.fillStyle(Palette.sun, 1).fillRoundedRect(at.x - 64, at.y + 92, 128, 70, 16);
      g.lineStyle(5, Palette.ink, 1).strokeRoundedRect(at.x - 64, at.y + 92, 128, 70, 16);
    });
    this.roundObjects.push(g);
    this.roundObjects.push(addPicture(this.s, Tex.Passenger, CUSTOMER.x, CUSTOMER.y, CUSTOMER.width, CUSTOMER.height).setName('customer'));
    SHOP_THINGS.forEach((at, i) => {
      const tex = SHOP_TOYS[(this.toy + this.game.round * 2 + i) % SHOP_TOYS.length];
      this.roundObjects.push(addPicture(this.s, tex, at.x, at.y, SHOP_THING.width, SHOP_THING.height).setName(`thing-${i}`));
      this.roundObjects.push(this.s.add.text(at.x, at.y + 127, String(r.prices[i]), numberStyle(52)).setOrigin(0.5).setName(`thing-price-${i}`));
    });
    const mid = (SHOP_THINGS[0].x + SHOP_THINGS[1].x) / 2;
    this.roundObjects.push(this.s.add.text(mid, SHOP_THINGS[0].y + 127, '+', numberStyle(56)).setOrigin(0.5));
    this.points.set(this.game.points);
    this.showStep();
    // The guide button says this round's own question again, after the game's opening line.
    this.s.setAsk(this.asks());
    if (ask) this.s.sayChain(this.asks());
  }

  /** The number buttons for this step and, for the change step, the friend's coin. */
  private showStep(): void {
    this.stepObjects.forEach((o) => o.destroy());
    this.stepObjects = [];
    const r = this.game.current;
    if (!r) return;
    markState('step', this.game.step === 0 ? 'total' : 'change');
    if (this.game.step === 1) {
      // The friend pays with a big coin (two for 50).
      const big = this.game.config.paid.includes(25) ? 25 : r.paid;
      const n = Math.round(r.paid / big);
      for (let k = 0; k < n; k++) this.stepObjects.push(drawCoin(this.s, big, PAID_COIN.x + (k - (n - 1) / 2) * 60, PAID_COIN.y - k * 10).setName(`paid-coin-${k}`));
      const tag = this.s.add.graphics();
      roundBox(tag, PAID_COIN.x, PAID_COIN.y + 110, 130, 64, Palette.white, Palette.ink, 16);
      this.stepObjects.push(tag, this.s.add.text(PAID_COIN.x, PAID_COIN.y + 110, String(r.paid), numberStyle(48)).setOrigin(0.5).setName('paid'));
      this.stepObjects.push(this.s.add.text(PAID_COIN.x - 140, SHOP_THINGS[0].y + 127, `= ${r.total}`, numberStyle(52)).setOrigin(0.5).setName('total'));
    }
    const look = this.game.config.max <= 10 ? 'both' : 'numerals';
    const row = (this.row = choiceRow(this.s, this.game.choices, look, (k) => this.answer(k)));
    this.stepObjects.push(...row.objects);
    const at = row.at(this.game.answer!);
    this.s.setTarget(at.x, at.y);
  }

  private answer(k: number): void {
    if (this.s.locked || !this.row) return;
    const r = this.game.current;
    if (!r) return;
    const row = this.row;
    const answer = this.game.answer!;
    const step = this.game.step;
    const out = this.game.answerWith(k);
    this.s.feedback(out, {
      say: line('cove.shop-change.again'),
      show: () => {
        const at = row.at(answer);
        this.s.glow(at.x, at.y, 90);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(row.button(k));
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.s.pop(row.button(k));
    const at = row.at(k);
    checkMark(this.s, at.x, at.y - 100);
    sayThenRun(this.s, priceLines(step === 0 ? r.total : r.change), () => {
      if (out.done) {
        this.s.finish(line('cove.shop-change.done'));
        return;
      }
      if (!out.roundDone) {
        // On to the change.
        this.s.locked = false;
        this.showStep();
        this.s.setAsk(this.asks(), true);
        this.s.sayChain(this.asks());
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(900, () => {
        this.s.locked = false;
        this.showRound(true);
      });
    });
  }
}
