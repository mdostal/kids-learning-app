import Phaser from 'phaser';
import { line } from '../../../content';
import { Board } from '../../../core/activities/maker/board';
import { levelFor, MENORAH_LOOKS, windowArea, windowNight, WINDOW, WINDOW_LEVELS, WINDOW_PIECES, type MenorahLook } from '../../../core/activities/maker/levels';
import { HOLDERS, holdersForNight, Menorah } from '../../../core/hanukkah/menorah';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { CANDLE_HEIGHT, CUP_Y, holderTap, holderX, MENORAH, SHAMASH_CUP_Y, SHAMASH_TAP, SHAMASH_X } from '../layout';
import { COUNT, HINT } from '../MenorahView';
import { DecorateEngine, TRAY } from './DecorateEngine';
import { drawWindowStage } from './stages';

const GOAL_NIGHT: Readonly<Record<number, string>> = {
  1: line('maker.window.goal.night.1'),
  2: line('maker.window.goal.night.2'),
  3: line('maker.window.goal.night.3'),
  4: line('maker.window.goal.night.4'),
  5: line('maker.window.goal.night.5'),
  6: line('maker.window.goal.night.6'),
  7: line('maker.window.goal.night.7'),
  8: line('maker.window.goal.night.8'),
};

/**
 * The menorah stands on the sill at 0.8 of its size in the menorah activity,
 * so its holders stay 64 px apart (the smallest touch target).
 */
export const WINDOW_MENORAH = { x: 470, bottom: WINDOW.sill - 68, scale: 0.8 } as const;
const MENORAH_Y = WINDOW_MENORAH.bottom - (300 * WINDOW_MENORAH.scale) / 2;

/** A point of the menorah activity's layout, moved onto the window sill. */
function onSill(x: number, y: number): { x: number; y: number } {
  return { x: WINDOW_MENORAH.x + (x - MENORAH.x) * WINDOW_MENORAH.scale, y: MENORAH_Y + (y - MENORAH.y) * WINDOW_MENORAH.scale };
}

/** Where to tap a holder or the shamash on the sill, and how big. */
export const windowHolderTap = (h: number) => onSill(holderTap(h).x, holderTap(h).y - 10);
export const WINDOW_SHAMASH_TAP = onSill(SHAMASH_TAP.x, SHAMASH_TAP.y - 10);
export const WINDOW_TAP_SIZE = { width: 80 * WINDOW_MENORAH.scale, height: 200 * WINDOW_MENORAH.scale } as const;

/** The two menorah buttons, in the tray column. */
export const LOOK_AT: Readonly<Record<MenorahLook, { x: number; y: number }>> = {
  gold: { x: (TRAY.left + TRAY.right) / 2, y: 360 },
  silver: { x: (TRAY.left + TRAY.right) / 2, y: 540 },
};
export const LOOK_SIZE = { width: 200, height: 150 } as const;

/** Spots on the glass for the e2e tests, clear of the menorah's candles. */
export const WINDOW_SPOTS = [
  { x: 240, y: 320 },
  { x: 380, y: 310 },
  { x: 560, y: 310 },
  { x: 700, y: 320 },
  { x: 230, y: 470 },
  { x: 710, y: 470 },
] as const;

/**
 * BD-03 Hanukkah window. Pick a menorah to stand in the window. L1 shows it
 * lit for a night; L2 and L3 first put tonight's candles in and light them
 * (L3 in order: in from the right, lit from the left, rules from the menorah
 * activity). Then decorate the glass with Hanukkah things only.
 */
export class HanukkahWindowView implements ActivityView {
  private readonly level = WINDOW_LEVELS[0];
  private readonly lookObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly holderZones: Phaser.GameObjects.Zone[] = [];
  private readonly menorah: Phaser.GameObjects.Image;
  private readonly candles: Phaser.GameObjects.Image[] = [];
  private readonly flames: Phaser.GameObjects.Image[] = [];
  private readonly shamash: Phaser.GameObjects.Image;
  private readonly shamashFlame: Phaser.GameObjects.Image;
  private look: MenorahLook | null = null;
  private night: number;
  private rules: Menorah | null = null;

  constructor(private readonly s: ActivityScene) {
    this.level = WINDOW_LEVELS[levelFor(s.mode, WINDOW_LEVELS.length)];
    this.night = windowNight(this.level, s.rng);
    drawWindowStage(s.add.graphics().setDepth(0));

    const sc = WINDOW_MENORAH.scale;
    this.menorah = s.add.image(WINDOW_MENORAH.x, WINDOW_MENORAH.bottom, Tex.Menorah).setOrigin(0.5, 1).setScale(sc).setDepth(2).setVisible(false);
    for (let h = 0; h < HOLDERS; h++) {
      const cup = onSill(holderX(h), CUP_Y + 2);
      const top = onSill(holderX(h), CUP_Y - CANDLE_HEIGHT + 6);
      this.candles.push(s.add.image(cup.x, cup.y, Tex.Candle).setOrigin(0.5, 1).setScale(sc).setDepth(3).setVisible(false));
      this.flames.push(s.add.image(top.x, top.y, Tex.Flame).setOrigin(0.5, 1).setScale(sc).setDepth(3).setVisible(false));
    }
    const cup = onSill(SHAMASH_X, SHAMASH_CUP_Y + 2);
    const top = onSill(SHAMASH_X, SHAMASH_CUP_Y - CANDLE_HEIGHT + 6);
    this.shamash = s.add.image(cup.x, cup.y, Tex.Shamash).setOrigin(0.5, 1).setScale(sc).setDepth(3).setVisible(false);
    this.shamashFlame = s.add.image(top.x, top.y, Tex.Flame).setOrigin(0.5, 1).setScale(sc).setDepth(3).setVisible(false);
    for (const f of [...this.flames, this.shamashFlame]) {
      s.tweens.add({ targets: f, scaleY: sc * 0.85, scaleX: sc * 1.1, duration: 260 + Math.random() * 120, yoyo: true, repeat: -1 });
    }

    this.drawLooks();
    s.setInstruction(line('maker.window.intro'));
  }

  intro(): string[] {
    return [line('maker.window.intro')];
  }

  // Choosing the menorah ------------------------------------------------------

  private drawLooks(): void {
    MENORAH_LOOKS.forEach((look) => {
      const at = LOOK_AT[look];
      const card = this.s.add.graphics().setDepth(30);
      card.fillStyle(Palette.cream, 1).fillRoundedRect(at.x - LOOK_SIZE.width / 2, at.y - LOOK_SIZE.height / 2, LOOK_SIZE.width, LOOK_SIZE.height, 20);
      card.lineStyle(4, Palette.snowShade, 1).strokeRoundedRect(at.x - LOOK_SIZE.width / 2, at.y - LOOK_SIZE.height / 2, LOOK_SIZE.width, LOOK_SIZE.height, 20);
      const img = this.s.add.image(at.x, at.y, Tex.Menorah).setScale(0.23).setDepth(31);
      this.tint(img, look);
      const zone = tapZone(this.s, at.x, at.y, LOOK_SIZE.width, LOOK_SIZE.height, () => this.choose(look)).setDepth(33).setName(`look-${look}`);
      this.lookObjects.push(card, img, zone);
    });
    this.s.setTarget(LOOK_AT.gold.x, LOOK_AT.gold.y);
  }

  private tint(img: Phaser.GameObjects.Image, look: MenorahLook): void {
    if (look === 'silver') img.setTint(Palette.silver);
    else img.clearTint();
  }

  private choose(look: MenorahLook): void {
    if (this.s.locked || this.look) return;
    this.look = look;
    for (const o of this.lookObjects) o.destroy();
    this.s.clearTarget();
    this.tint(this.menorah, look);
    this.menorah.setVisible(true);
    this.shamash.setVisible(true);
    this.s.pop(this.menorah);
    markState('menorah', look);
    if (!this.level.candles) {
      // L1: tonight's candles are already lit.
      this.showLit(this.night);
      this.s.praise();
      this.s.sayChain([line('maker.window.custom'), line('maker.window.decorate')]);
      this.decorate();
      return;
    }
    this.startCandles();
  }

  // Tonight's candles (L2, L3) -----------------------------------------------

  private startCandles(): void {
    this.rules = new Menorah(this.s.mode, this.s.rng, { nights: [this.night], place: true, ordered: this.level.ordered });
    for (let h = 0; h < HOLDERS; h++) {
      const at = windowHolderTap(h);
      this.holderZones.push(tapZone(this.s, at.x, at.y, WINDOW_TAP_SIZE.width, WINDOW_TAP_SIZE.height, () => this.tapHolder(h)).setDepth(20).setName(`holder-${h}`));
    }
    const sh = WINDOW_SHAMASH_TAP;
    this.holderZones.push(tapZone(this.s, sh.x, sh.y, WINDOW_TAP_SIZE.width, WINDOW_TAP_SIZE.height, () => this.tapShamash()).setDepth(20).setName('shamash-spot'));
    this.refresh();
    this.s.instruct(GOAL_NIGHT[this.night]);
  }

  private tapShamash(): void {
    const r = this.rules;
    if (!r || this.s.locked) return;
    const fb = this.s.react(r.tapShamash(), (h) => HINT[h], this.shamash);
    if (fb.kind !== 'right') return;
    this.s.pop(this.shamash);
    this.refresh();
    this.s.instruct(r.ordered ? line('hanukkah.menorah.shamash-hard') : line('hanukkah.menorah.shamash'));
  }

  private tapHolder(h: number): void {
    const r = this.rules;
    if (!r || this.s.locked) return;
    const placing = r.phase === 'place';
    const fb = this.s.react(r.tapHolder(h), (hint) => HINT[hint], this.candles[h].visible ? this.candles[h] : undefined);
    if (fb.kind === 'wrong' || fb.kind === 'ignored') return;
    this.refresh();
    this.s.pop(this.candles[h]);
    if (placing) {
      const count = COUNT[r.placed.size - 1];
      if (r.phase === 'shamash') this.s.sayThen(count, () => this.s.instruct(HINT['shamash-first']));
      else this.s.say(count);
      return;
    }
    const count = COUNT[r.lit.size - 1];
    if (fb.kind !== 'done') {
      this.s.say(count);
      return;
    }
    // All lit: now the window.
    for (const z of this.holderZones) z.destroy();
    this.holderZones.length = 0;
    this.rules = null;
    this.s.praise();
    this.s.setInstruction(line('maker.window.decorate'));
    this.s.sayThen(count, line('maker.window.decorate'));
    this.decorate();
  }

  private refresh(): void {
    const r = this.rules;
    if (!r) return;
    for (let h = 0; h < HOLDERS; h++) {
      this.candles[h].setVisible(r.placed.has(h));
      this.flames[h].setVisible(r.lit.has(h));
    }
    this.shamashFlame.setVisible(r.shamashLit);
    // The e2e tests follow the next step.
    const next = r.phase === 'place' ? r.nextHolder : r.phase === 'shamash' ? -1 : (r.nextCandle ?? [...r.placed].find((h) => !r.lit.has(h)) ?? null);
    if (next === -1) this.s.setTarget(WINDOW_SHAMASH_TAP.x, WINDOW_SHAMASH_TAP.y);
    else if (next !== null) this.s.setTarget(windowHolderTap(next).x, windowHolderTap(next).y);
    markState('menorah', `${r.night}|${r.phase}|${r.placed.size}|${r.lit.size}`);
  }

  /** The menorah lit for a night, all at once (L1, and a reopened picture). */
  private showLit(night: number): void {
    const lit = new Set(holdersForNight(night));
    for (let h = 0; h < HOLDERS; h++) {
      this.candles[h].setVisible(lit.has(h));
      this.flames[h].setVisible(lit.has(h));
    }
    this.shamash.setVisible(true);
    this.shamashFlame.setVisible(true);
  }

  // Decorating ---------------------------------------------------------------

  private decorate(): void {
    new DecorateEngine(this.s, {
      board: new Board(this.s.mode, windowArea),
      tray: WINDOW_PIECES.map((kind) => ({ kind })),
      activity: `${this.s.launch.worldId}/${this.s.launch.activityId}`,
      doneLine: line('maker.window.done'),
      scene: () => ({ look: this.look ?? 'gold', night: this.night }),
      onReopen: (scene) => {
        const look = MENORAH_LOOKS.find((l) => l === scene.look) ?? 'gold';
        const night = typeof scene.night === 'number' && scene.night >= 1 && scene.night <= HOLDERS ? scene.night : this.night;
        this.look = look;
        this.night = night;
        this.tint(this.menorah, look);
        this.showLit(night);
      },
      spots: WINDOW_SPOTS,
    });
  }
}
