import Phaser from 'phaser';
import { line } from '../../../content';
import { SkipCount } from '../../../core/activities/numbers/sense';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { addPicture, checkMark, Points, sayThenRun } from '../letters/kit';
import { isCalm, numberLine } from './kit';
import { BANK_FROG, BANKS, FAR_BANK, RIVER, STONE, stoneAt, type Pt } from './layout';

const HOP_MS = 360;

/**
 * Skip counting (MA-16): numbered stones across the water. Tap them in skip
 * order (10, 20, 30... then by 5s, then by 2s) and the frog hops from stone
 * to stone, saying each number, until it reaches the far bank. The intro
 * counts the first three stones out loud so the child hears the pattern.
 */
export class SkipCountView implements ActivityView {
  private readonly game: SkipCount;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private stones = new Map<number, Phaser.GameObjects.Container>();
  private frog: Phaser.GameObjects.Image | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new SkipCount(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('cove.skip-count.intro'));
    this.showRound();
  }

  /** Each path's question: "Tap the stones in order." and how the count starts ("ten, twenty, thirty"). */
  private ask(): string[] {
    return [this.s.shortAsk, ...(this.game.current?.path.slice(0, 3) ?? []).map(numberLine)];
  }

  intro(): string[] {
    // "Cross the water! Tap the stones in skip order. Listen: ten, twenty, thirty."
    return [line('cove.skip-count.intro'), ...(this.game.current?.path.slice(0, 3) ?? []).map(numberLine)];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.stones.clear();
    const r = this.game.current;
    if (!r) return;
    this.s.setAsk(this.ask(), true);
    markState('check', 'none');
    markState('path', r.path.join(','));
    const g = this.s.add.graphics();
    // Two grassy banks and the river between them.
    g.fillStyle(Palette.grass, 1)
      .fillRoundedRect(BANKS.near.x, BANKS.y, BANKS.near.width, BANKS.height, 30)
      .fillRoundedRect(BANKS.far.x, BANKS.y, BANKS.far.width, BANKS.height, 30);
    g.fillStyle(Palette.portal, 1).fillRect(RIVER.x, RIVER.y, RIVER.width, RIVER.height);
    g.lineStyle(4, Palette.blue, 1);
    const waveLeft = RIVER.x + 40;
    const waveRight = RIVER.x + RIVER.width - 40;
    for (let y = 330; y < 700; y += 90) for (let x = waveLeft + ((y / 90) % 2) * 60; x + 50 <= waveRight; x += 180) g.lineBetween(x, y, x + 50, y);
    this.roundObjects.push(g);
    r.stones.forEach((n, i) => {
      const p = stoneAt(i);
      const sg = this.s.add.graphics();
      sg.fillStyle(Palette.silver, 1).fillEllipse(0, 6, STONE.width, STONE.height);
      sg.lineStyle(4, Palette.ink, 1).strokeEllipse(0, 6, STONE.width, STONE.height);
      sg.fillStyle(Palette.white, 1).fillEllipse(0, 0, STONE.width - 30, STONE.height - 34);
      const num = this.s.add.text(0, 2, String(n), numberStyle(n >= 100 ? 34 : 42)).setOrigin(0.5);
      const stone = this.s.add.container(p.x, p.y, [sg, num]).setName(`stone-${n}`);
      this.stones.set(n, stone);
      this.roundObjects.push(stone, tapZone(this.s, p.x, p.y, STONE.width, STONE.height, () => this.tap(n)).setName(`stone-zone-${n}`));
    });
    this.frog = addPicture(this.s, Tex.Frog, BANK_FROG.x, BANK_FROG.y, BANK_FROG.width, BANK_FROG.height).setName('skip-frog').setDepth(10);
    this.roundObjects.push(this.frog);
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private hop(to: Pt, done?: () => void): void {
    const frog = this.frog;
    if (!frog) return;
    if (isCalm(this.s)) {
      frog.setPosition(to.x, to.y - 20);
      done?.();
      return;
    }
    this.s.tweens.add({ targets: frog, x: to.x, duration: HOP_MS });
    this.s.tweens.add({ targets: frog, y: Math.min(frog.y, to.y) - 60, duration: HOP_MS / 2, ease: 'Sine.easeOut', onComplete: () => {
      this.s.tweens.add({ targets: frog, y: to.y - 20, duration: HOP_MS / 2, ease: 'Sine.easeIn', onComplete: () => done?.() });
    } });
  }

  private tap(n: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const crossed = this.game.crossed;
    const next = this.game.next;
    const out = this.game.tap(n);
    if (out.verdict === 'ignored') return;
    this.s.feedback(out, {
      // "Count on from the last stone..." then the last two stones crossed.
      say: [line('cove.skip-count.again'), ...r.path.slice(Math.max(0, crossed - 2), crossed).map(numberLine)],
      show: () => {
        const p = stoneAt(r.stones.indexOf(next ?? -1));
        this.s.glow(p.x, p.y, STONE.width / 2 + 10);
      },
    });
    const stone = this.stones.get(n);
    if (out.verdict === 'wrong') {
      if (stone) this.s.shake(stone);
      return;
    }
    this.points.set(this.game.points);
    const at = stoneAt(r.stones.indexOf(n));
    this.hop(at);
    if (stone) this.s.pop(stone);
    if (!out.roundDone) {
      this.s.say(numberLine(n));
      this.updateTarget();
      return;
    }
    // The last stone: the frog hops onto the far bank.
    this.s.locked = true;
    this.s.clearTarget();
    this.s.time.delayedCall(isCalm(this.s) ? 0 : HOP_MS + 60, () => {
      this.hop(FAR_BANK, () => {
        checkMark(this.s, FAR_BANK.x, FAR_BANK.y - 110);
        sayThenRun(this.s, [numberLine(n)], () => {
          if (out.done) {
            this.s.finish(line('cove.skip-count.done'));
            return;
          }
          this.s.praise();
          this.s.time.delayedCall(900, () => {
            this.s.locked = false;
            this.showRound();
            // A new path: how it counts is heard before a stone takes a tap.
            this.s.hear(this.ask());
          });
        });
      });
    });
  }

  /** For the e2e tests: the stone to tap next. */
  private updateTarget(): void {
    const r = this.game.current;
    const next = this.game.next;
    if (!r || next === undefined) return;
    const p = stoneAt(r.stones.indexOf(next));
    this.s.setTarget(p.x, p.y);
  }
}
