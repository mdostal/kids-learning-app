import Phaser from 'phaser';
import { line } from '../../../content';
import { Measure } from '../../../core/activities/numbers/shop';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { fit } from '../CollectView';
import { measureAgainLine } from './hintLines';
import { checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { BAR_NOTE, NOTE_SIZE, QuestionNote } from '../questionNote';
import { choiceRow, isCalm, numberLine, type ChoiceRow } from './kit';
import { BLOCK_PILE, MEASURE_ASK, MEASURE_CHOICE_Y, MEASURE_RIBBON, measureSlot, PLANT, plantBox, RIBBON, ribbonBox, ribbonY, type Box } from './layout';
import { pointerTravel } from '../../hiDpi';

const RIBBON_COLORS = [Palette.coral, Palette.blue];
const BLOCK_COLORS = [Palette.sun, Palette.leaf];

/**
 * Measuring (MA-19). L1: two ribbons start at the same line; tap the longer
 * (or shorter). L2: tap three plants from shortest to tallest. L3: put blocks
 * along a ribbon (drag or tap the pile; each snaps to the end of the last, so
 * there are no gaps), then tap how many blocks long it is.
 */
export class MeasureView implements ActivityView {
  private readonly game: Measure;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private pileBlock: Phaser.GameObjects.Container | null = null;
  private row: ChoiceRow | null = null;
  private note: QuestionNote | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new Measure(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y).setDepth(20);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.dragEnd(obj));
    s.setInstruction(line('cove.measure.intro'));
    // Nothing is being asked once the game closes.
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('askCard', 'none'));
    this.showRound(false);
  }

  intro(): string[] {
    return [line('cove.measure.intro'), ...this.asks()];
  }

  private asks(): string[] {
    const r = this.game.current;
    if (!r) return [];
    if (r.task === 'blocks') return [this.game.covered ? line('cove.measure.ask.count') : line('cove.measure.ask.blocks')];
    if (r.task === 'order') return [line('cove.measure.ask.taller')];
    return [r.ask === 'shorter' ? line('cove.measure.ask.shorter') : line('cove.measure.ask.longer')];
  }

  private showRound(ask: boolean): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.pileBlock = null;
    this.row = null;
    this.note?.destroy();
    this.note = null;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('measure', `${r.task}:${r.lengths.join(',')}`);
    if (r.task === 'longer') this.drawRibbons();
    else if (r.task === 'order') this.drawPlants();
    else this.drawBlockRibbon();
    this.drawAsk();
    this.points.set(this.game.points);
    this.updateTarget();
    // The guide button says the round's own question again (longer or shorter changes from round to round).
    this.s.setAsk(this.asks());
    if (ask) this.s.hear(this.asks());
  }

  /**
   * What is asked, as a picture on a card under the name plate. The two
   * ribbons look the same whether the longer or the shorter one is wanted, so
   * without this only the spoken words said which.
   */
  private drawAsk(): void {
    const r = this.game.current!;
    const at = BAR_NOTE;
    const { w, h } = NOTE_SIZE.bar;
    if (r.task === 'blocks') {
      // "Blocks = ?": the box fills with the number once it is found.
      this.note = new QuestionNote(this.s, at, NOTE_SIZE.bar, (x, y, size) => {
        const g = this.s.add.graphics();
        roundBox(g, x, y, size * MEASURE_ASK.block.w, size * MEASURE_ASK.block.h, BLOCK_COLORS[0], Palette.ink, 8);
        return g;
      });
      markState('askCard', 'blocks');
      return;
    }
    const g = this.s.add.graphics().setDepth(8);
    roundBox(g, at.x, at.y, w, h, Palette.white, Palette.ink, 26);
    this.roundObjects.push(g);
    const A = MEASURE_ASK;
    if (r.task === 'order') {
      // Three bars from short to tall, numbered in the order to tap them.
      A.plants.xs.forEach((dx, i) => {
        const top = at.y + A.plants.base - A.plants.heights[i];
        g.fillStyle(Palette.leaf, 1).fillRoundedRect(at.x + dx - A.plants.width / 2, top, A.plants.width, A.plants.heights[i], 5);
        g.lineStyle(3, Palette.ink, 1).strokeRoundedRect(at.x + dx - A.plants.width / 2, top, A.plants.width, A.plants.heights[i], 5);
        this.roundObjects.push(this.s.add.text(at.x + dx, top - A.plants.number, String(i + 1), numberStyle(22)).setOrigin(0.5).setDepth(9));
      });
      markState('askCard', 'order');
      return;
    }
    // A short bar beside a long bar; the one to find is gold, with a hand pointing down at it.
    const want = r.ask === 'shorter' ? 'short' : 'long';
    for (const kind of ['short', 'long'] as const) {
      const bar = A.bars[kind];
      const x = at.x + bar.x - bar.w / 2;
      const y = at.y + A.bars.dy - A.bars.thick / 2;
      g.fillStyle(kind === want ? Palette.sun : Palette.snowShade, 1).fillRoundedRect(x, y, bar.w, A.bars.thick, 6);
      g.lineStyle(3, kind === want ? Palette.ink : Palette.silver, 1).strokeRoundedRect(x, y, bar.w, A.bars.thick, 6);
      if (kind === want) this.roundObjects.push(fit(this.s.add.image(at.x + bar.x, at.y + A.hand.dy, Tex.Hand), A.hand.size).setAngle(90).setDepth(9));
    }
    markState('askCard', want === 'short' ? 'shorter' : 'longer');
  }

  /** L1: two ribbons from the same start line. */
  private drawRibbons(): void {
    const r = this.game.current!;
    const g = this.s.add.graphics();
    // The start line both ribbons begin at.
    g.lineStyle(6, Palette.ink, 1).lineBetween(RIBBON.left - 8, ribbonY(0) - 90, RIBBON.left - 8, ribbonY(1) + 90);
    r.lengths.forEach((n, i) => {
      const y = ribbonY(i);
      const w = n * RIBBON.unit;
      roundBox(g, RIBBON.left + w / 2, y, w, RIBBON.height, RIBBON_COLORS[i], Palette.ink, 18);
      // A little bow at the end, so the end is easy to see.
      g.fillStyle(RIBBON_COLORS[i], 1).fillTriangle(RIBBON.left + w, y, RIBBON.left + w + 40, y - 34, RIBBON.left + w + 40, y + 34);
      g.lineStyle(4, Palette.ink, 1).strokeTriangle(RIBBON.left + w, y, RIBBON.left + w + 40, y - 34, RIBBON.left + w + 40, y + 34);
    });
    this.roundObjects.push(g);
    r.lengths.forEach((n, i) => {
      const b = ribbonBox(i, n);
      this.roundObjects.push(tapZone(this.s, b.x, b.y, b.width, b.height, () => this.tap(i)).setName(`ribbon-${i}`));
    });
  }

  /** L2: three plants in pots, standing on the same shelf. */
  private drawPlants(): void {
    const r = this.game.current!;
    const n = r.lengths.length;
    const g = this.s.add.graphics();
    roundBox(g, 590, PLANT.base + 14, 900, 28, Palette.wood, Palette.ink, 10);
    r.lengths.forEach((len, i) => {
      const b = plantBox(i, n, len);
      const stem = len * PLANT.unit;
      const potTop = PLANT.base - 70;
      g.lineStyle(14, Palette.leafDark, 1).lineBetween(b.x, potTop, b.x, potTop - stem);
      g.lineStyle(8, Palette.leaf, 1).lineBetween(b.x, potTop, b.x, potTop - stem);
      for (let k = 1; k * 70 < stem; k++) {
        const side = k % 2 === 0 ? 1 : -1;
        g.fillStyle(Palette.leaf, 1).fillEllipse(b.x + side * 24, potTop - k * 70, 44, 22);
        g.lineStyle(3, Palette.ink, 1).strokeEllipse(b.x + side * 24, potTop - k * 70, 44, 22);
      }
      g.fillStyle(Palette.coral, 1).fillCircle(b.x, potTop - stem, 18);
      g.lineStyle(4, Palette.ink, 1).strokeCircle(b.x, potTop - stem, 18);
      g.fillStyle(Palette.sun, 1).fillCircle(b.x, potTop - stem, 7);
      g.fillStyle(Palette.earth, 1).fillRoundedRect(b.x - 50, potTop, 100, 70, 12);
      g.lineStyle(5, Palette.ink, 1).strokeRoundedRect(b.x - 50, potTop, 100, 70, 12);
    });
    this.roundObjects.push(g);
    r.lengths.forEach((len, i) => {
      const b = plantBox(i, n, len);
      this.roundObjects.push(tapZone(this.s, b.x, b.y, b.width, b.height, () => this.tap(i)).setName(`plant-${i}`));
    });
  }

  /** L3: one ribbon, a pile of blocks, and a start line. */
  private drawBlockRibbon(): void {
    const r = this.game.current!;
    const g = this.s.add.graphics();
    const w = r.lengths[0] * MEASURE_RIBBON.unit;
    g.lineStyle(6, Palette.ink, 1).lineBetween(MEASURE_RIBBON.left - 6, MEASURE_RIBBON.y - 140, MEASURE_RIBBON.left - 6, MEASURE_RIBBON.y + 50);
    roundBox(g, MEASURE_RIBBON.left + w / 2, MEASURE_RIBBON.y, w, MEASURE_RIBBON.height, Palette.lilac, Palette.ink, 16);
    // The block pile: a crate the next block sits on.
    roundBox(g, BLOCK_PILE.x, BLOCK_PILE.y + 30, BLOCK_PILE.width, BLOCK_PILE.height - 50, Palette.wood, Palette.ink, 18);
    this.roundObjects.push(g);
    this.roundObjects.push(tapZone(this.s, BLOCK_PILE.x, BLOCK_PILE.y, BLOCK_PILE.width, BLOCK_PILE.height, () => this.addBlock()).setName('block-pile'));
    this.newPileBlock();
  }

  private block(x: number, y: number, k: number): Phaser.GameObjects.Container {
    const g = this.s.add.graphics();
    roundBox(g, 0, 0, MEASURE_RIBBON.unit - 4, 70, BLOCK_COLORS[k % 2], Palette.ink, 12);
    return this.s.add.container(x, y, [g]);
  }

  private newPileBlock(): void {
    const b = this.block(BLOCK_PILE.x, BLOCK_PILE.y - 20, this.game.placed).setSize(MEASURE_RIBBON.unit + 20, 100).setName('pile-block');
    b.setInteractive({ useHandCursor: true, draggable: true });
    b.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
      if (pointerTravel(p) < 12) this.addBlock();
    });
    this.pileBlock = b;
    this.roundObjects.push(b);
  }

  private dragEnd(obj: Phaser.GameObjects.Container): void {
    if (obj !== this.pileBlock || this.s.locked) return;
    const r = this.game.current!;
    const right = MEASURE_RIBBON.left + r.lengths[0] * MEASURE_RIBBON.unit;
    if (obj.y < MEASURE_RIBBON.y + 90 && obj.y > MEASURE_RIBBON.y - 220 && obj.x > MEASURE_RIBBON.left - 60 && obj.x < right + 120) this.addBlock();
    else this.s.tweens.add({ targets: obj, x: BLOCK_PILE.x, y: BLOCK_PILE.y - 20, duration: 220, ease: 'Quad.easeOut', onComplete: () => obj.setDepth(0) });
  }

  /** One block goes down at the end of the row (never a gap). */
  private addBlock(): void {
    if (this.s.locked || !this.pileBlock) return;
    const k = this.game.addBlock();
    if (k < 0) return;
    const b = this.pileBlock;
    b.disableInteractive().setName(`ribbon-block-${k}`);
    this.pileBlock = null;
    const at = measureSlot(k);
    this.s.svc.sound.play(Tones.tap);
    this.s.tweens.add({ targets: b, x: at.x, y: at.y, duration: 220, ease: 'Quad.easeOut', onComplete: () => b.setDepth(0) });
    this.roundObjects.push(this.s.add.text(at.x, at.y, String(k + 1), numberStyle(40)).setOrigin(0.5).setAlpha(0).setDepth(5));
    const label = this.roundObjects[this.roundObjects.length - 1] as Phaser.GameObjects.Text;
    this.s.tweens.add({ targets: label, alpha: 1, delay: 220, duration: 120 });
    this.s.say(numberLine(k + 1));
    if (!this.game.covered) {
      this.newPileBlock();
      this.updateTarget();
      return;
    }
    // Covered: how many blocks long?
    const r = this.game.current!;
    markState('step', 'count');
    this.row = choiceRow(this.s, r.choices, 'numerals', (n) => this.count(n), MEASURE_CHOICE_Y);
    this.roundObjects.push(...this.row.objects);
    this.s.setAsk([line('cove.measure.ask.count')]);
    // The number buttons are drawn; their question comes in a moment, and taps wait for it from now.
    this.s.listen(1000, 700);
    this.s.time.delayedCall(700, () => this.s.hear([line('cove.measure.ask.count')]));
    this.updateTarget();
  }

  private tap(i: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const answer = this.game.answer;
    const n = r.lengths.length;
    const out = this.game.tap(i);
    if (out.verdict === 'ignored') return;
    const boxOf = (k: number): Box => (r.task === 'order' ? plantBox(k, n, r.lengths[k]) : ribbonBox(k, r.lengths[k]));
    this.s.feedback(out, {
      say: measureAgainLine(r.ask),
      show: () => {
        const b = boxOf(answer);
        this.s.glow(b.x, b.y, Math.min(b.width, b.height) / 2 + 10);
      },
    });
    if (out.verdict === 'wrong') return;
    this.points.set(this.game.points);
    const b = boxOf(i);
    if (r.task === 'order') {
      // Number the plant: 1 for the shortest, then 2, then 3.
      const place = this.game.placed === 0 ? n : this.game.placed;
      const badge = this.s.add.graphics();
      badge.fillStyle(Palette.white, 1).fillCircle(b.x, PLANT.base - 35, 30).lineStyle(5, Palette.sunDark, 1).strokeCircle(b.x, PLANT.base - 35, 30);
      this.roundObjects.push(badge, this.s.add.text(b.x, PLANT.base - 35, String(place), numberStyle(40)).setOrigin(0.5));
      if (!out.roundDone) {
        this.s.say(numberLine(place));
        this.updateTarget();
        return;
      }
    }
    this.endRound(out.done, b.x, b.y - b.height / 2 - 40);
  }

  private count(k: number): void {
    if (this.s.locked || !this.row) return;
    const r = this.game.current;
    if (!r) return;
    const row = this.row;
    const out = this.game.count(k);
    this.s.feedback(out, {
      say: line('cove.measure.again'),
      show: () => {
        const at = row.at(r.lengths[0]);
        this.s.glow(at.x, at.y, 90);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(row.button(k));
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.note?.found(k, isCalm(this.s));
    this.s.pop(row.button(k));
    const at = row.at(k);
    this.endRound(out.done, at.x, at.y - 100, [numberLine(k)]);
  }

  private endRound(done: boolean, x: number, y: number, said: string[] = []): void {
    this.s.locked = true;
    this.s.clearTarget();
    checkMark(this.s, x, y);
    sayThenRun(this.s, said, () => {
      if (done) {
        this.s.finish(line('cove.measure.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(900, () => {
        this.s.locked = false;
        this.showRound(true);
      });
    });
  }

  /** For the e2e tests: the ribbon or plant to tap, the pile, or the count. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    if (r.task === 'blocks') {
      if (this.row) {
        const at = this.row.at(r.lengths[0]);
        this.s.setTarget(at.x, at.y);
      } else this.s.setTarget(BLOCK_PILE.x, BLOCK_PILE.y);
      return;
    }
    const k = this.game.answer;
    const b = r.task === 'order' ? plantBox(k, r.lengths.length, r.lengths[k]) : ribbonBox(k, r.lengths[k]);
    this.s.setTarget(b.x, b.y);
  }
}
