import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { NumberLine } from '../../../core/activities/numbers/sense';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { addPicture, checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { isCalm, numberLine } from './kit';
import { thereAndBack } from '../../steady';
import { JUMP_CARD, PIER_FROG, PLANK, plankAt, type Pt } from './layout';

// "Jump three forward." and "Jump two back." for every jump size (the lines test reads these prefixes).
const FORWARD = new Set(lineGroup('cove.number-line.ask.forward.'));
const BACK = new Set(lineGroup('cove.number-line.ask.back.'));

function askLine(jump: number): string {
  const id = `cove.number-line.ask.${jump < 0 ? 'back' : 'forward'}.${Math.abs(jump)}`;
  if (!(jump < 0 ? BACK : FORWARD).has(id)) throw new Error(`Unknown line id "${id}"`);
  return id;
}

const HOP_MS = 320;

/**
 * Number line jumps (MA-08): a frog sits on a numbered plank of the pier.
 * Nubbin says "jump 3 forward" (the card shows an arrow and three dots); tap
 * the plank where it lands, and the frog hops there one plank at a time.
 * L3 asks two jumps in a row from where the frog landed.
 */
export class NumberLineView implements ActivityView {
  private readonly game: NumberLine;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly askObjects: Phaser.GameObjects.GameObject[] = [];
  private planks = new Map<number, Phaser.GameObjects.Container>();
  private frog: Phaser.GameObjects.Image | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new NumberLine(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setAsk([askLine(this.game.jump)], true);
    this.showRound();
  }

  intro(): string[] {
    return [line('cove.number-line.intro'), askLine(this.game.jump)];
  }

  private plankSpot(n: number): Pt {
    return plankAt(n - (this.game.current?.lo ?? 0));
  }

  private frogSpot(n: number): Pt {
    const p = this.plankSpot(n);
    return { x: p.x, y: p.y + PIER_FROG.dy };
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.planks.clear();
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    // Water under the pier, then posts, then the planks with their numbers.
    const water = this.s.add.graphics();
    water.fillStyle(Palette.portal, 1).fillRoundedRect(70, 600, 1040, 150, 30);
    water.lineStyle(4, Palette.blue, 1);
    for (let x = 110; x < 1090; x += 120) water.lineBetween(x, 700, x + 50, 700);
    this.roundObjects.push(water);
    for (const n of this.game.planks) {
      const p = this.plankSpot(n);
      const g = this.s.add.graphics();
      g.fillStyle(Palette.woodDark, 1).fillRect(-10, PLANK.height / 2 - 10, 20, 90);
      roundBox(g, 0, 0, PLANK.width, PLANK.height, Palette.wood, Palette.ink, 14);
      g.fillStyle(Palette.cream, 1).fillRoundedRect(-30, -34, 60, 60, 12);
      const num = this.s.add.text(0, -4, String(n), numberStyle(n >= 10 ? 38 : 46)).setOrigin(0.5);
      const plank = this.s.add.container(p.x, p.y, [g, num]).setName(`plank-${n}`);
      this.planks.set(n, plank);
      this.roundObjects.push(plank, tapZone(this.s, p.x, p.y, PLANK.width, PLANK.height, () => this.answer(n)).setName(`plank-zone-${n}`));
    }
    const at = this.frogSpot(this.game.at);
    this.frog = addPicture(this.s, Tex.Frog, at.x, at.y, PIER_FROG.width, PIER_FROG.height).setName('pier-frog').setDepth(10);
    this.roundObjects.push(this.frog);
    this.points.set(this.game.points);
    this.showAsk();
  }

  /** The jump card: an arrow the way the frog goes and one dot for each plank. */
  private showAsk(): void {
    this.askObjects.forEach((o) => o.destroy());
    this.askObjects.length = 0;
    const jump = this.game.jump;
    if (!jump) return;
    markState('frog', String(this.game.at));
    markState('jump', String(jump));
    const g = this.s.add.graphics();
    roundBox(g, 0, 0, JUMP_CARD.width, JUMP_CARD.height, Palette.white, Palette.blue, 26);
    const dir = jump < 0 ? -1 : 1;
    // The arrow.
    g.lineStyle(10, Palette.ink, 1).lineBetween(-110 * dir, -18, 110 * dir, -18);
    g.fillStyle(Palette.ink, 1).fillTriangle(120 * dir, -18, 96 * dir, -36, 96 * dir, 0);
    const n = Math.abs(jump);
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * 40;
      g.fillStyle(Palette.leaf, 1).fillCircle(x, 26, 13);
      g.lineStyle(3, Palette.ink, 1).strokeCircle(x, 26, 13);
    }
    this.askObjects.push(this.s.add.container(JUMP_CARD.x, JUMP_CARD.y, [g]).setName('jump-card'));
    const land = this.plankSpot(this.game.landing);
    this.s.setTarget(land.x, land.y);
  }

  private answer(n: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const from = this.game.at;
    const jump = this.game.jump;
    const landing = this.game.landing;
    const out = this.game.answer(n);
    this.s.feedback(out, {
      say: [line('cove.number-line.again'), ...this.hops(from, jump).map(numberLine)],
      show: () => {
        const p = this.plankSpot(landing);
        this.s.glow(p.x, p.y, PLANK.height / 2 + 10);
      },
    });
    const plank = this.planks.get(n);
    if (out.verdict === 'wrong' && plank) this.s.shake(plank);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.askObjects.forEach((o) => o.destroy());
    this.askObjects.length = 0;
    // The frog hops one plank at a time, then the plank it lands on is said.
    const hops = this.hops(from, jump);
    const frog = this.frog!;
    const calm = isCalm(this.s);
    hops.forEach((k, i) => {
      const to = this.frogSpot(k);
      if (calm) {
        if (i === hops.length - 1) frog.setPosition(to.x, to.y);
        return;
      }
      this.s.time.delayedCall(i * HOP_MS, () => {
        if (!frog.active) return;
        this.s.tweens.add({ targets: frog, x: to.x, duration: HOP_MS - 20 });
        thereAndBack(this.s, frog, { y: to.y - 50 }, { duration: (HOP_MS - 20) / 2, ease: 'Sine.easeOut' });
      });
    });
    const after = calm ? 0 : hops.length * HOP_MS;
    this.s.time.delayedCall(after, () => {
      const p = this.plankSpot(n);
      checkMark(this.s, p.x, p.y);
      if (plank) this.s.pop(plank);
      sayThenRun(this.s, [numberLine(n)], () => {
        if (out.done) {
          this.s.finish(line('cove.number-line.done'));
          return;
        }
        this.s.praise();
        this.s.time.delayedCall(900, () => {
          this.s.locked = false;
          if (out.roundDone) this.showRound();
          else this.showAsk();
          // The next jump is heard before a plank takes a tap.
          const ask = askLine(this.game.jump);
          this.s.setAsk([ask], true);
          this.s.hear([ask]);
        });
      });
    });
  }

  /** The planks the frog touches on a jump, after the one it starts on. */
  private hops(from: number, jump: number): number[] {
    const dir = jump < 0 ? -1 : 1;
    return Array.from({ length: Math.abs(jump) }, (_, i) => from + dir * (i + 1));
  }
}
