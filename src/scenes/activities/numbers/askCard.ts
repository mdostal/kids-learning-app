import Phaser from 'phaser';
import { Palette } from '../../../core/palette';
import { Tex } from '../../textures';
import type { ActivityScene } from '../ActivityScene';
import { fit } from '../CollectView';
import { roundBox } from '../letters/kit';
import { BAR_NOTE, NOTE_SIZE } from '../questionNote';
import { BALANCE_ASK, balanceAskPans, MORE_ASK, morePileWidth } from './layout';

/** The card the picture asks sit on: under the name plate, where the counting games show "how many?". */
function card(s: ActivityScene): Phaser.GameObjects.Graphics {
  const { w, h } = NOTE_SIZE.bar;
  const g = s.add.graphics().setDepth(8);
  roundBox(g, BAR_NOTE.x, BAR_NOTE.y, w, h, Palette.white, Palette.ink, 26);
  return g;
}

/** A hand pointing straight down, its tip at (x, tipY). */
function hand(s: ActivityScene, x: number, tipY: number, size: number): Phaser.GameObjects.Image {
  return fit(s.add.image(x, tipY - size / 2, Tex.Hand), size).setAngle(90).setDepth(9);
}

/** More or less: two dots beside five; the wanted pile is gold under a hand. Returns what it drew. */
export function moreAskCard(s: ActivityScene, want: 'more' | 'fewer'): Phaser.GameObjects.GameObject[] {
  const g = card(s);
  const A = MORE_ASK;
  const out: Phaser.GameObjects.GameObject[] = [g];
  for (const kind of ['few', 'many'] as const) {
    const pile = A.piles[kind];
    const gold = (kind === 'many') === (want === 'more');
    const left = BAR_NOTE.x + pile.x - morePileWidth(pile.n) / 2 + A.dot.r;
    for (let k = 0; k < pile.n; k++) {
      const x = left + k * (A.dot.r * 2 + A.dot.gap);
      g.fillStyle(gold ? Palette.sun : Palette.snowShade, 1).fillCircle(x, BAR_NOTE.y + A.dy, A.dot.r);
      g.lineStyle(3, Palette.ink, gold ? 1 : 0.45).strokeCircle(x, BAR_NOTE.y + A.dy, A.dot.r);
    }
    if (gold) out.push(hand(s, BAR_NOTE.x + pile.x, BAR_NOTE.y + A.hand.dy + A.hand.size / 2, A.hand.size));
  }
  return out;
}

/**
 * Heavier or lighter: a small balance, always tipped the same way (low pan on the left: layout.ts
 * balanceAskPans); the wanted pan (low for heavier, high for lighter) is gold under a hand. The card
 * shows what kind of pan to look for on the big balance, not which side it is on.
 */
export function balanceAskCard(s: ActivityScene, want: 'heavier' | 'lighter'): Phaser.GameObjects.GameObject[] {
  const g = card(s);
  const B = BALANCE_ASK;
  const { x: cx, y: cy } = BAR_NOTE;
  const at = balanceAskPans();
  const low = { x: cx + at.low.x, y: cy + at.low.y };
  const high = { x: cx + at.high.x, y: cy + at.high.y };
  const mid = (low.y + high.y) / 2;
  // The post and the tipped beam.
  g.fillStyle(Palette.wood, 1).fillRect(cx - B.post.w / 2, mid, B.post.w, cy + B.post.foot - mid);
  g.lineStyle(4, Palette.ink, 1).lineBetween(low.x, low.y, high.x, high.y);
  for (const [pan, gold] of [
    [low, want === 'heavier'],
    [high, want === 'lighter'],
  ] as const) {
    g.fillStyle(gold ? Palette.sun : Palette.snowShade, 1).fillRoundedRect(pan.x - B.pan.w / 2, pan.y - B.pan.thick / 2, B.pan.w, B.pan.thick, 4);
    g.lineStyle(3, gold ? Palette.ink : Palette.silver, 1).strokeRoundedRect(pan.x - B.pan.w / 2, pan.y - B.pan.thick / 2, B.pan.w, B.pan.thick, 4);
  }
  const wanted = want === 'heavier' ? low : high;
  // Named for the browser test, which reads where the hand is.
  return [g, hand(s, wanted.x, wanted.y - B.pan.thick / 2 - B.hand.gap, B.hand.size).setName('ask-hand')];
}
