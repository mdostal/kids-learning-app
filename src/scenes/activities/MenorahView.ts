import Phaser from 'phaser';
import { HOLDERS, Menorah, type MenorahHint } from '../../core/hanukkah/menorah';
import { Palette } from '../../core/palette';
import { line } from '../../content';
import { markState } from '../../services';
import { Tex } from '../textures';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { CANDLE_HEIGHT, CUP_Y, holderTap, holderX, MENORAH, nightDot, SHAMASH_CUP_Y, SHAMASH_TAP, SHAMASH_X } from './layout';

/** The menorah hint lines (also used by the Hanukkah window, BD-03). */
export const HINT: Readonly<Record<MenorahHint, string>> = {
  'shamash-first': line('hanukkah.menorah.hint.shamash-first'),
  'place-first': line('hanukkah.menorah.hint.place-first'),
  'from-right': line('hanukkah.menorah.hint.from-right'),
  'from-left': line('hanukkah.menorah.hint.from-left'),
  'no-candle': line('hanukkah.menorah.hint.no-candle'),
};

const NIGHT: Readonly<Record<number, string>> = {
  1: line('hanukkah.menorah.night.1'),
  2: line('hanukkah.menorah.night.2'),
  3: line('hanukkah.menorah.night.3'),
  4: line('hanukkah.menorah.night.4'),
  5: line('hanukkah.menorah.night.5'),
  6: line('hanukkah.menorah.night.6'),
  7: line('hanukkah.menorah.night.7'),
  8: line('hanukkah.menorah.night.8'),
};

/** Nubbin counts each candle: "One!", "Two!"... */
export const COUNT: readonly string[] = [
  line('hanukkah.count.1'),
  line('hanukkah.count.2'),
  line('hanukkah.count.3'),
  line('hanukkah.count.4'),
  line('hanukkah.count.5'),
  line('hanukkah.count.6'),
  line('hanukkah.count.7'),
  line('hanukkah.count.8'),
];

/**
 * Light the menorah night by night (rules: src/core/hanukkah/menorah.ts).
 * Tap the shamash, then the candles; in Hard, first put tonight's candles in.
 */
export class MenorahView implements ActivityView {
  private readonly rules: Menorah;
  private readonly candles: Phaser.GameObjects.Image[] = [];
  private readonly flames: Phaser.GameObjects.Image[] = [];
  private readonly shamash: Phaser.GameObjects.Image;
  private readonly shamashFlame: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Ellipse;
  private readonly dots: Phaser.GameObjects.Arc[] = [];

  constructor(private readonly host: ActivityScene) {
    const scene = host;
    this.rules = new Menorah(host.mode, host.rng);

    // A warm glow behind whatever Easy asks for next (the shamash, then the candles).
    this.glow = scene.add.ellipse(SHAMASH_X, SHAMASH_CUP_Y - 50, 90, 170, Palette.star, 0.8).setVisible(false);
    scene.tweens.add({ targets: this.glow, alpha: 0.25, duration: 600, yoyo: true, repeat: -1 });

    scene.add.image(MENORAH.x, MENORAH.y, Tex.Menorah).setName('menorah');
    for (let i = 0; i < HOLDERS; i++) this.dots.push(scene.add.circle(nightDot(i).x, nightDot(i).y, 14, Palette.white).setStrokeStyle(4, Palette.ink));

    for (let h = 0; h < HOLDERS; h++) {
      this.candles.push(scene.add.image(holderX(h), CUP_Y + 2, Tex.Candle).setOrigin(0.5, 1).setName(`candle-${h}`));
      this.flames.push(scene.add.image(holderX(h), CUP_Y - CANDLE_HEIGHT + 6, Tex.Flame).setOrigin(0.5, 1));
      const at = holderTap(h);
      scene.add
        .zone(at.x, at.y - 10, 76, 200)
        .setName(`holder-${h}`)
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.tapHolder(h));
    }
    this.shamash = scene.add.image(SHAMASH_X, SHAMASH_CUP_Y + 2, Tex.Shamash).setOrigin(0.5, 1).setName('shamash');
    this.shamashFlame = scene.add.image(SHAMASH_X, SHAMASH_CUP_Y - CANDLE_HEIGHT + 6, Tex.Flame).setOrigin(0.5, 1);
    scene.add
      .zone(SHAMASH_TAP.x, SHAMASH_TAP.y - 10, 76, 200)
      .setName('shamash-spot')
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.tapShamash());

    for (const f of [...this.flames, this.shamashFlame]) {
      scene.tweens.add({ targets: f, scaleY: 0.85, scaleX: 1.1, duration: 260 + Math.random() * 120, yoyo: true, repeat: -1 });
    }

    this.refresh();
  }

  /** The view talks in steps (start), so the panel has no intro of its own to say. */
  intro(): string[] {
    return [];
  }

  start(): void {
    this.startNight(true);
  }

  private startNight(first: boolean): void {
    // "Night two! Two candles tonight, and the shamash." then what to do.
    const r = this.rules;
    const todo =
      r.mode === 'hard'
        ? line('hanukkah.menorah.start-hard')
        : first
          ? line('hanukkah.menorah.start-easy')
          : HINT['shamash-first'];
    this.host.sayThenAsk(NIGHT[r.night], () => this.host.instruct(todo));
  }

  private tapShamash(): void {
    const fb = this.host.react(this.rules.tapShamash(), (h) => HINT[h], this.shamash);
    if (fb.kind !== 'right') return;
    this.host.pop(this.shamash);
    this.refresh();
    this.host.instruct(this.rules.mode !== 'hard' ? line('hanukkah.menorah.shamash') : line('hanukkah.menorah.shamash-hard'));
  }

  private tapHolder(h: number): void {
    const placing = this.rules.phase === 'place';
    const target = this.candles[h].visible ? this.candles[h] : undefined;
    const fb = this.host.react(this.rules.tapHolder(h), (hint) => HINT[hint], target);
    if (fb.kind === 'wrong' || fb.kind === 'ignored') return;
    this.refresh();
    this.host.pop(this.candles[h]);
    if (placing) {
      const count = COUNT[this.rules.placed.size - 1];
      // All of tonight's candles are in: now the shamash.
      if (this.rules.phase === 'shamash') {
        this.host.sayThenAsk(count, () => this.host.instruct(HINT['shamash-first']));
      } else this.host.say(count);
      return;
    }
    const count = COUNT[this.rules.lit.size - 1];
    if (fb.kind === 'done') {
      this.host.sayThen(count, () => this.host.finish(line('hanukkah.menorah.done')));
    } else if (this.rules.nightComplete) {
      // Tonight is lit: enjoy it for a moment, then the next night.
      // The next night's question is on its way: taps wait from here to the end of it.
      this.host.sayThenAsk(count, () =>
        this.host.sayThenAsk(line('hanukkah.menorah.night-done'), () => {
          this.rules.nextNight();
          this.refresh();
          this.startNight(false);
        }),
      );
    } else this.host.say(count);
  }

  /** Nothing moves on its own here. */

  private refresh(): void {
    const r = this.rules;
    for (let h = 0; h < HOLDERS; h++) {
      this.candles[h].setVisible(r.placed.has(h));
      this.flames[h].setVisible(r.lit.has(h));
    }
    this.shamashFlame.setVisible(r.shamashLit);
    this.dots.forEach((d, i) => d.setFillStyle(i < r.night ? Palette.gold : Palette.white));

    // Easy only: glow behind the shamash until it is lit.
    const easyShamash = r.mode !== 'hard' && r.phase === 'shamash';
    this.glow.setVisible(easyShamash);
    markState('menorah', `${r.night}|${r.phase}|${r.placed.size}|${r.lit.size}`);
  }
}
