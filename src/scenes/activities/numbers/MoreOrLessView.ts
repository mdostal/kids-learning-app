import Phaser from 'phaser';
import { line } from '../../../content';
import { MoreOrLess, type Net } from '../../../core/activities/numbers/games';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, checkMark, Points, roundBox } from '../letters/kit';
import { moreAskCard } from './askCard';
import { moreAgainLine } from './hintLines';
import { isCalm } from './kit';
import { fishAt, NET, NETS, pairAt, SAME, type Pt } from './layout';

const FISH = { width: 72, height: 60 };
const SIDES = ['left', 'right'] as const;

/**
 * More or less (MA-10): two nets of fish. Tap the net with more (L1 very
 * different amounts, L2 close ones), or with fewer on L3, where "the same"
 * is a third button. The hint lines the fish up one to one so the leftover
 * fish show which net has more; its spoken line fits the word asked (hintLines.ts).
 */
export class MoreOrLessView implements ActivityView {
  private readonly game: MoreOrLess;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private nets: Record<'left' | 'right', Phaser.GameObjects.Container> | null = null;
  private fish: Record<'left' | 'right', { img: Phaser.GameObjects.Image; home: Pt }[]> = { left: [], right: [] };
  private same: Phaser.GameObjects.Container | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new MoreOrLess(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    // The guide says the whole question again, and only the question.
    s.setAsk(this.asks(), true);
    // Nothing is being asked once the game closes.
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('askCard', 'none'));
    this.showRound();
  }

  intro(): string[] {
    return [line('cove.more-or-less.intro'), ...this.asks()];
  }

  private asks(): string[] {
    const r = this.game.current;
    if (!r) return [];
    const ask = r.ask === 'more' ? line('cove.more-or-less.ask.more') : line('cove.more-or-less.ask.fewer');
    return r.choices.includes('same') ? [ask, line('cove.more-or-less.ask.same')] : [ask];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.same = null;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('nets', `${r.left},${r.right}`);
    markState('ask', r.ask);
    // The nets look the same whether more or fewer is wanted: a card under the name plate shows which.
    this.roundObjects.push(...moreAskCard(this.s, r.ask));
    markState('askCard', r.ask);
    const amounts = { left: r.left, right: r.right };
    const nets = {} as Record<'left' | 'right', Phaser.GameObjects.Container>;
    for (const side of SIDES) {
      const at = NETS[side];
      const g = this.s.add.graphics();
      roundBox(g, 0, 0, NET.width, NET.height, Palette.sky, Palette.blue, 34);
      // Netting: a few thin lines, so a net reads as a net.
      g.lineStyle(2, Palette.portal, 1);
      for (let x = -NET.width / 2 + 50; x < NET.width / 2; x += 50) g.lineBetween(x, -NET.height / 2 + 8, x, NET.height / 2 - 8);
      for (let y = -NET.height / 2 + 50; y < NET.height / 2; y += 50) g.lineBetween(-NET.width / 2 + 8, y, NET.width / 2 - 8, y);
      nets[side] = this.s.add.container(at.x, at.y, [g]).setName(`net-${side}`);
      this.roundObjects.push(nets[side]);
      this.fish[side] = Array.from({ length: amounts[side] }, (_, k) => {
        const home = fishAt(at, k, amounts[side]);
        const img = addPicture(this.s, Tex.WordFish, home.x, home.y, FISH.width, FISH.height).setName(`fish-${side}-${k}`);
        this.roundObjects.push(img);
        return { img, home };
      });
      this.roundObjects.push(tapZone(this.s, at.x, at.y, NET.width, NET.height, () => this.answer(side)).setName(`net-zone-${side}`));
    }
    this.nets = nets;
    if (r.choices.includes('same')) {
      // "The same": two equal stacks of dots with an equals sign between them, no words.
      const g = this.s.add.graphics();
      roundBox(g, 0, 0, SAME.width, SAME.height, Palette.white, Palette.blue, 26);
      for (const dx of [-55, 55]) for (let k = 0; k < 3; k++) {
        g.fillStyle(Palette.coral, 1).fillCircle(dx, -26 + k * 26, 10);
        g.lineStyle(3, Palette.ink, 1).strokeCircle(dx, -26 + k * 26, 10);
      }
      g.fillStyle(Palette.ink, 1).fillRect(-22, -14, 44, 9).fillRect(-22, 6, 44, 9);
      this.same = this.s.add.container(SAME.x, SAME.y, [g]).setName('same');
      this.roundObjects.push(this.same, tapZone(this.s, SAME.x, SAME.y, SAME.width, SAME.height, () => this.answer('same')).setName('same-zone'));
    }
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private spot(net: Net): Pt {
    return net === 'same' ? SAME : NETS[net];
  }

  private answer(choice: Net): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const out = this.game.answer(choice);
    this.s.feedback(out, {
      say: moreAgainLine(r.ask),
      show: () => {
        this.lineUp();
        const at = this.spot(r.answer);
        this.s.glow(at.x, at.y, r.answer === 'same' ? SAME.width / 2 + 10 : NET.width / 2);
      },
    });
    const hit = choice === 'same' ? this.same : this.nets?.[choice];
    if (out.verdict === 'wrong' && hit) this.s.shake(hit);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    if (hit) this.s.pop(hit);
    const at = this.spot(choice);
    checkMark(this.s, at.x, at.y);
    if (out.done) {
      this.s.time.delayedCall(350, () => this.s.finish(line('cove.more-or-less.done')));
      return;
    }
    this.s.praise();
    this.s.time.delayedCall(1600, () => {
      this.s.locked = false;
      this.showRound();
      // Each round's question is heard before a net takes a tap (more or fewer changes from round to round).
      const asks = this.asks();
      this.s.setAsk(asks, true);
      this.s.hear(asks);
    });
  }

  /** The hint: the fish swim out into two rows, one under the other, so the extra ones show; then they swim back. */
  private lineUp(): void {
    const calm = isCalm(this.s);
    markState('lined', 'up');
    for (const side of SIDES) {
      this.fish[side].forEach(({ img, home }, k) => {
        const to = pairAt(side, k);
        img.setDepth(20);
        if (calm) img.setPosition(to.x, to.y);
        else this.s.tweens.add({ targets: img, x: to.x, y: to.y, duration: 500, ease: 'Sine.easeInOut' });
        this.s.time.delayedCall(3200, () => {
          if (!img.active) return;
          if (calm) img.setPosition(home.x, home.y);
          else this.s.tweens.add({ targets: img, x: home.x, y: home.y, duration: 500, ease: 'Sine.easeInOut' });
          markState('lined', 'none');
        });
      });
    }
  }

  /** For the e2e tests: the right net, or "the same". */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    const at = this.spot(r.answer);
    this.s.setTarget(at.x, at.y);
  }
}
