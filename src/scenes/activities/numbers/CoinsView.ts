import Phaser from 'phaser';
import { line } from '../../../content';
import { Coins } from '../../../core/activities/numbers/shop';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle } from '../common';
import { addPicture, checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { numberLine } from './kit';
import { COIN_TAP, COUNTER, PRICE_TAG, paidAt, trayAt, type Pt } from './layout';
import { drawCoin, priceLines, SHOP_TOYS } from './shop-kit';
import { pointerTravel } from '../../hiDpi';

interface TrayCoin {
  value: number;
  home: Pt;
  box: Phaser.GameObjects.Container;
}

/**
 * Play coins (MA-17): a toy with a price tag; pay exactly by dragging coins
 * from the tray to the counter, or tapping them. The counter adds up what is
 * on it. A coin that pays too much bounces back; tap a coin on the counter to
 * take it back (the last one first). The coins are our own design, values from config.
 */
export class CoinsView implements ActivityView {
  private readonly game: Coins;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private tray: TrayCoin[] = [];
  private paid: Phaser.GameObjects.Container[] = [];
  private totalText: Phaser.GameObjects.Text | null = null;
  private toy = 0;

  constructor(private readonly s: ActivityScene) {
    this.game = new Coins(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    this.toy = Math.floor(s.rng() * SHOP_TOYS.length);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y).setDepth(20);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.dragEnd(obj));
    s.setInstruction(line('cove.coins.intro'));
    this.showRound(false);
  }

  intro(): string[] {
    const r = this.game.current;
    return r ? [line('cove.coins.intro'), line('cove.coins.price'), ...priceLines(r.price)] : [line('cove.coins.intro')];
  }

  private showRound(ask: boolean): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.paid = [];
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('price', String(r.price));
    const g = this.s.add.graphics();
    // The price tag hangs from a string, with the toy above it.
    roundBox(g, PRICE_TAG.x, PRICE_TAG.y, PRICE_TAG.width, PRICE_TAG.height, Palette.cream, Palette.ink, 24);
    g.fillStyle(Palette.sun, 1).fillRoundedRect(PRICE_TAG.x - 80, PRICE_TAG.y + 30, 160, 84, 18);
    g.lineStyle(5, Palette.ink, 1).strokeRoundedRect(PRICE_TAG.x - 80, PRICE_TAG.y + 30, 160, 84, 18);
    // The counter: a wooden top where the coins go.
    roundBox(g, COUNTER.x, COUNTER.y, COUNTER.width, COUNTER.height, Palette.wood, Palette.ink, 30);
    roundBox(g, COUNTER.x, COUNTER.y - 30, COUNTER.width - 40, COUNTER.height - 90, Palette.woodDark, Palette.ink, 22);
    roundBox(g, COUNTER.x + 250, COUNTER.y + 82, 150, 64, Palette.white, Palette.ink, 16);
    this.roundObjects.push(g);
    const toy = SHOP_TOYS[(this.toy + this.game.round) % SHOP_TOYS.length];
    this.roundObjects.push(addPicture(this.s, toy, PRICE_TAG.x, PRICE_TAG.y - 40, 150, 150).setName('toy'));
    this.roundObjects.push(this.s.add.text(PRICE_TAG.x, PRICE_TAG.y + 72, String(r.price), numberStyle(64)).setOrigin(0.5).setName('price'));
    this.totalText = this.s.add.text(COUNTER.x + 250, COUNTER.y + 82, '0', numberStyle(48)).setOrigin(0.5).setName('counter-total');
    this.roundObjects.push(this.totalText);
    // The tray: one coin of each kind, which never runs out.
    const values = this.game.config.coins;
    this.tray = values.map((value, i) => this.trayCoin(value, trayAt(i, values.length)));
    this.points.set(this.game.points);
    this.updateTarget();
    // The guide button says this round's own question again, after the game's opening line.
    this.s.setAsk([line('cove.coins.price'), ...priceLines(r.price)]);
    if (ask) this.s.hear([line('cove.coins.price'), ...priceLines(r.price)]);
  }

  private trayCoin(value: number, home: Pt): TrayCoin {
    const box = drawCoin(this.s, value, home.x, home.y).setSize(COIN_TAP.width, COIN_TAP.height);
    box.setInteractive({ useHandCursor: true, draggable: true });
    const c = { value, home, box };
    box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
      if (pointerTravel(p) < 12) this.pay(c);
    });
    this.roundObjects.push(box);
    return c;
  }

  private dragEnd(obj: Phaser.GameObjects.Container): void {
    const c = this.tray.find((k) => k.box === obj);
    if (!c || this.s.locked) return;
    if (Math.abs(obj.x - COUNTER.x) < COUNTER.width / 2 + 20 && Math.abs(obj.y - COUNTER.y) < COUNTER.height / 2 + 30) this.pay(c);
    else this.goHome(c);
  }

  private goHome(c: TrayCoin): void {
    this.s.tweens.add({ targets: c.box, x: c.home.x, y: c.home.y, duration: 220, ease: 'Quad.easeOut', onComplete: () => c.box.setDepth(0) });
  }

  private pay(c: TrayCoin): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const hint = this.game.hintCoin;
    const out = this.game.pay(c.value);
    if (out.verdict === 'ignored') return;
    this.s.feedback(out, {
      // Every coin is paid on the one counter: the answer is the coin.
      answer: c.value,
      say: line('cove.coins.again'),
      show: () => {
        const k = this.tray.find((t) => t.value === hint);
        if (k) this.s.glow(k.home.x, k.home.y, COIN_TAP.width / 2);
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome(c);
      this.s.time.delayedCall(240, () => this.s.shake(c.box));
      return;
    }
    // A fresh coin lands on the counter; the tray coin goes back to the tray.
    const k = this.paid.length;
    const from = { x: c.box.x, y: c.box.y };
    c.box.setPosition(c.home.x, c.home.y).setDepth(0);
    const spot = paidAt(k);
    const coin = drawCoin(this.s, c.value, from.x, from.y).setDepth(10 + k);
    this.paid.push(coin);
    this.roundObjects.push(coin);
    if (!out.roundDone) {
      // Only the last coin paid can be taken back, so the counter's targets never overlap.
      this.paid.forEach((p) => p.disableInteractive());
      coin.setSize(COIN_TAP.width * 0.8, COIN_TAP.height * 0.8);
      coin.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.takeBack(coin));
    }
    // The new coin starts on top of the tray coin, so it only takes taps once it lies on the counter;
    // a quick second tap on the tray coin would otherwise take it straight back.
    this.s.tweens.add({
      targets: coin,
      x: spot.x,
      y: spot.y,
      scale: 0.8,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!out.roundDone && coin.active && this.paid[this.paid.length - 1] === coin) coin.setInteractive({ useHandCursor: true });
      },
    });
    if (!out.roundDone) {
      this.showTotal();
      this.s.say(numberLine(this.game.total));
      this.updateTarget();
      return;
    }
    // Paid just right.
    this.showTotal(r.price);
    this.paid.forEach((p) => p.disableInteractive());
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.s.time.delayedCall(300, () => {
      checkMark(this.s, COUNTER.x, COUNTER.y - 30);
      sayThenRun(this.s, priceLines(r.price), () => {
        if (out.done) {
          this.s.finish(line('cove.coins.done'));
          return;
        }
        this.s.praise();
        this.s.time.delayedCall(900, () => {
          this.s.locked = false;
          this.showRound(true);
        });
      });
    });
  }

  /** Tap a coin on the counter to take it back (never wrong). */
  private takeBack(coin: Phaser.GameObjects.Container): void {
    if (this.s.locked) return;
    const i = this.paid.indexOf(coin);
    if (i < 0 || !this.game.takeBack(i)) return;
    this.paid.splice(i, 1);
    coin.destroy();
    // The coin before it can be taken back next.
    const last = this.paid[this.paid.length - 1];
    if (last) last.setInteractive({ useHandCursor: true });
    this.showTotal();
    this.updateTarget();
  }

  private showTotal(total = this.game.total): void {
    this.totalText?.setText(String(total));
    markState('paid', String(total));
  }

  /** For the e2e tests: the coin the hint would glow. */
  private updateTarget(): void {
    const t = this.tray.find((k) => k.value === this.game.hintCoin);
    if (t) this.s.setTarget(t.home.x, t.home.y);
  }
}
