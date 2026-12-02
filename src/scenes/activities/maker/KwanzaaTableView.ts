import Phaser from 'phaser';
import { line } from '../../../content';
import { Board, type Goal } from '../../../core/activities/maker/board';
import { levelFor, tableArea, TABLE_DECOR, TABLE_LEVELS } from '../../../core/activities/maker/levels';
import { KWANZAA_SYMBOLS, SymbolOrder, type KwanzaaSymbol } from '../../../core/activities/maker/steps';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { DecorateEngine, TRAY } from './DecorateEngine';
import { makePiece, pieceBox } from './pieces';
import { drawTableStage } from './stages';

const SYMBOL: Readonly<Record<KwanzaaSymbol, string>> = {
  mkeka: line('maker.table.symbol.mkeka'),
  kinara: line('maker.table.symbol.kinara'),
  mishumaa: line('maker.table.symbol.mishumaa'),
  mazao: line('maker.table.symbol.mazao'),
  muhindi: line('maker.table.symbol.muhindi'),
  kikombe: line('maker.table.symbol.kikombe'),
  zawadi: line('maker.table.symbol.zawadi'),
};
const ASK: Readonly<Record<KwanzaaSymbol, string>> = {
  mkeka: line('maker.table.ask.mkeka'),
  kinara: line('maker.table.ask.kinara'),
  mishumaa: line('maker.table.ask.mishumaa'),
  mazao: line('maker.table.ask.mazao'),
  muhindi: line('maker.table.ask.muhindi'),
  kikombe: line('maker.table.ask.kikombe'),
  zawadi: line('maker.table.ask.zawadi'),
};
const GOAL: Readonly<Record<string, string>> = { 'unity-cup': line('maker.table.goal.unity-cup') };

/** Where each symbol is set on the table when Nubbin names it (L3): the mat in the middle, the rest on and around it. */
export const SYMBOL_SPOT: Readonly<Record<KwanzaaSymbol, { x: number; y: number }>> = {
  mkeka: { x: 470, y: 600 },
  kinara: { x: 470, y: 540 },
  mishumaa: { x: 330, y: 540 },
  mazao: { x: 610, y: 650 },
  muhindi: { x: 340, y: 660 },
  kikombe: { x: 610, y: 540 },
  zawadi: { x: 470, y: 690 },
};

/** Spots on the table for the e2e tests (the smallest tray piece is dropped on each). */
export const TABLE_SPOTS = [
  { x: 200, y: 500 },
  { x: 340, y: 500 },
  { x: 600, y: 500 },
  { x: 740, y: 500 },
  { x: 200, y: 680 },
  { x: 740, y: 680 },
] as const;

/** The symbol buttons while Nubbin names them (L3), in the tray column. */
export function symbolAt(i: number): { x: number; y: number } {
  return { x: TRAY.cols[i % 2], y: TRAY.rows[0] + Math.floor(i / 2) * 105 };
}
export const SYMBOL_BUTTON = 96;

/**
 * BD-04 Kwanzaa table. Set the table with the seven symbols, the mkeka (the
 * mat) first. L1 sets it freely; L2 also asks for the unity cup; in L3 Nubbin
 * names each symbol, says what it stands for once it is picked, then the
 * table is decorated with our own cloth patterns.
 */
export class KwanzaaTableView implements ActivityView {
  private readonly order: SymbolOrder | null;
  private readonly goals: readonly Goal[];
  private readonly buttons: Phaser.GameObjects.GameObject[] = [];
  private readonly symbolViews = new Map<KwanzaaSymbol, Phaser.GameObjects.Container>();
  private readonly setOut: Phaser.GameObjects.Container[] = [];
  private engine: DecorateEngine | null = null;
  private saidMore = false;

  constructor(private readonly s: ActivityScene) {
    const level = TABLE_LEVELS[levelFor(s.mode, TABLE_LEVELS.length)];
    this.goals = level.goals;
    drawTableStage(s.add.graphics().setDepth(0));
    if (level.named) {
      this.order = new SymbolOrder(s.mode, s.rng);
      KWANZAA_SYMBOLS.forEach((symbol, i) => {
        const at = symbolAt(i);
        const bg = s.add.graphics().setDepth(30);
        bg.fillStyle(Palette.cream, 1).fillRoundedRect(at.x - SYMBOL_BUTTON / 2, at.y - SYMBOL_BUTTON / 2, SYMBOL_BUTTON, SYMBOL_BUTTON, 18);
        bg.lineStyle(3, Palette.snowShade, 1).strokeRoundedRect(at.x - SYMBOL_BUTTON / 2, at.y - SYMBOL_BUTTON / 2, SYMBOL_BUTTON, SYMBOL_BUTTON, 18);
        const view = makePiece(s, symbol, at.x, at.y).setDepth(31);
        view.setScale(Math.min(1, 84 / pieceBox(symbol)));
        this.symbolViews.set(symbol, view);
        this.buttons.push(bg, view, tapZone(s, at.x, at.y, SYMBOL_BUTTON, SYMBOL_BUTTON, () => this.choose(symbol)).setDepth(33).setName(`symbol-${symbol}`));
      });
      this.aim();
    } else {
      this.order = null;
      this.decorate([...KWANZAA_SYMBOLS, ...TABLE_DECOR]);
    }
  }

  intro(): string[] {
    if (this.order) return [line('maker.table.intro-hard'), ASK[this.order.want!]];
    return [line('maker.table.intro'), ...(this.engine?.firstGoalLine() ?? [])];
  }

  // L3: Nubbin names the symbols ---------------------------------------------

  private aim(): void {
    const want = this.order?.want;
    if (!want) return;
    const at = symbolAt(KWANZAA_SYMBOLS.indexOf(want));
    this.s.setTarget(at.x, at.y);
    this.s.setInstruction(ASK[want]);
    markState('symbol', want);
  }

  private choose(symbol: KwanzaaSymbol): void {
    const o = this.order;
    if (!o || this.s.locked || o.complete) return;
    const want = o.want!;
    const out = o.choose(symbol);
    this.s.feedback(out, {
      say: ASK[want],
      show: () => {
        const at = symbolAt(KWANZAA_SYMBOLS.indexOf(want));
        this.s.glow(at.x, at.y, 60);
      },
    });
    if (out.verdict === 'wrong') return this.s.shake(this.symbolViews.get(symbol)!);
    if (out.verdict !== 'right') return;
    this.symbolViews.get(symbol)!.setAlpha(0.3);
    const spot = SYMBOL_SPOT[symbol];
    const placed = makePiece(this.s, symbol, spot.x, spot.y).setDepth(symbol === 'mkeka' ? 4 : 6);
    this.setOut.push(placed);
    this.s.pop(placed);
    if (!o.complete) {
      this.aim();
      this.s.sayThen(SYMBOL[symbol], ASK[o.want!]);
      return;
    }
    // All seven are out: on to decorating with our cloth patterns.
    for (const b of this.buttons) b.destroy();
    for (const v of this.setOut) v.destroy();
    this.s.praise();
    this.s.setInstruction(line('maker.table.decorate'));
    this.s.sayThen(SYMBOL[symbol], line('maker.table.decorate'));
    this.decorate([...TABLE_DECOR, ...KWANZAA_SYMBOLS]);
    // The seven symbols stay where they were set, as pieces the child can move.
    this.engine!.board.setUp(KWANZAA_SYMBOLS.map((k) => ({ kind: k, ...SYMBOL_SPOT[k] })));
    this.engine!.render();
  }

  // Setting and decorating ---------------------------------------------------

  private decorate(tray: readonly string[]): void {
    const minPieces = this.order ? KWANZAA_SYMBOLS.length + 2 : undefined;
    this.engine = new DecorateEngine(this.s, {
      board: new Board(this.s.mode, tableArea, this.goals, minPieces),
      tray: tray.map((kind) => ({ kind })),
      activity: `${this.s.launch.worldId}/${this.s.launch.activityId}`,
      doneLine: line('maker.table.done'),
      goalLine: (g) => GOAL[g.id],
      under: ['mkeka', ...TABLE_DECOR],
      onChange: () => this.afterChange(),
      spots: TABLE_SPOTS,
    });
  }

  /** Once the mat is down (L1, L2), ask for the other symbols. */
  private afterChange(): void {
    if (this.order || this.saidMore || !this.engine) return;
    if (!this.engine.board.pieces.some((p) => p.kind === 'mkeka')) return;
    this.saidMore = true;
    if (!this.engine.openGoals.length) this.s.say(line('maker.table.more'));
    else this.s.sayThen(line('maker.table.more'), this.engine.firstGoalLine()[0]);
  }
}
