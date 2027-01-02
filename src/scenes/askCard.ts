import Phaser from 'phaser';
import { FOCUS } from '../core/mirrorLayout';
import { mirror } from '../ui/a11yMirrors';
import { HOME_CARD } from '../core/lantern/homeMap';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { ShadeQuiet } from '../core/shadeQuiet';

/**
 * The "shall we?" card: a big picture, its words, any stars this child has
 * earned, and two round buttons (go and stay). The Lantern map asks with it
 * before going into a place, and every game sign asks with it before its game
 * opens (W21c, PANT-1832), so a child meets one card everywhere.
 *
 * It waits as long as the child likes; nothing is on a timer, and tapping
 * outside it means stay (but not the quick taps that opened it, `SHADE_QUIET`). Where it goes is `placeCard` (core/lantern/homeMap.ts),
 * which keeps it off the guide.
 */

const FONT = '"Baloo 2", "Nunito", "Trebuchet MS", system-ui, sans-serif';
const INK = '#3b2a1c';
const CREAM = 0xfff6e2;
const WOOD = 0x9a6a3c;
const GO_GREEN = 0x3fae5a;
const STAY_BLUE = 0x7f9bb8;
/** The go button's radius on this card. */
const GO_R = 82;

export const CARD_W = HOME_CARD.width;
export const CARD_H = HOME_CARD.height;
/** The picture's height on the card. */
const PICTURE = 236;
/** A game's kind badge on the card: its radius. */
export const CARD_BADGE = 34;
/** The words are drawn smaller when they would not fit across the card. */
const WORD_ROOM = CARD_W - 48;

export interface AskCardSpec {
  /** The card's centre on screen (`placeCard(...).cardX`). */
  cardX: number;
  /** Texture of the big picture. */
  picture: string;
  /** A game's kind badge (badgeTexture in spotSign.ts), at the picture's bottom left like on its sign. */
  badge?: string;
  /** The words under the picture: a place's word, or a game's name. */
  word: string;
  /** Stars this child has earned there (only earned ones are drawn: empty marks read as "disabled"). */
  stars?: number;
  depth: number;
  /** Fewer animations (grown-up setting): the go button does not pulse. */
  calm: boolean;
  /** Played on a button tap, before its action. */
  onTap: () => void;
  onGo: () => void;
  onStay: () => void;
}

export interface AskCard {
  container: Phaser.GameObjects.Container;
  /** Where the buttons are on screen (the tests tap them). */
  goAt: { x: number; y: number };
  stayAt: { x: number; y: number };
}

/** Draw the card, fading in. The caller keeps it and destroys it when the child has answered. */
export function showAskCard(scene: Phaser.Scene, spec: AskCardSpec): AskCard {
  const cx = spec.cardX;
  const cy = GAME_HEIGHT / 2 + 44;
  const card = scene.add.container(0, 0).setDepth(spec.depth);
  const press = new CardPress();
  const shade = scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x1d2b3a, 0.56).setOrigin(0).setInteractive();
  // The real time: the scene's own is that of its last frame, which is old when the picture has stalled.
  const quiet = new ShadeQuiet(performance.now());
  press.tap(shade, () => {
    if (quiet.over(performance.now())) spec.onStay();
  });
  const panel = scene.add.graphics();
  panel.fillStyle(0x000000, 0.18).fillRoundedRect(cx - CARD_W / 2 - 14, cy - CARD_H / 2 - 4, CARD_W + 28, CARD_H + 28, 50);
  panel.fillStyle(WOOD, 1).fillRoundedRect(cx - CARD_W / 2 - 14, cy - CARD_H / 2 - 14, CARD_W + 28, CARD_H + 28, 50);
  panel.fillStyle(CREAM, 1).fillRoundedRect(cx - CARD_W / 2, cy - CARD_H / 2, CARD_W, CARD_H, 38);
  const block = scene.add.zone(cx, cy, CARD_W + 28, CARD_H + 28).setInteractive();
  press.tap(block, () => {});
  const picture = scene.add.image(cx, cy - 150, spec.picture).setName('card-picture');
  picture.setScale(Math.min(PICTURE / picture.height, (CARD_W - 60) / picture.width));
  const word = scene.add.text(cx, cy - 24, spec.word, { fontFamily: FONT, fontSize: '52px', fontStyle: 'bold', color: INK }).setOrigin(0.5, 0).setName('card-word');
  if (word.width > WORD_ROOM) word.setScale(WORD_ROOM / word.width);
  card.add([shade, panel, block, picture, word]);
  if (spec.badge) card.add(scene.add.image(cx - picture.displayWidth / 2 + 8, cy - 150 + picture.displayHeight / 2 - 18, spec.badge).setName('card-badge'));

  const found = spec.stars ?? 0;
  if (found > 0) {
    card.add(scene.add.text(cx, cy + 44, '★'.repeat(Math.min(found, 12)), { fontFamily: FONT, fontSize: '30px', color: '#e0a21a' }).setOrigin(0.5, 0));
  }

  const goAt = { x: cx + 62, y: cy + 150 };
  const stayAt = { x: cx - 122, y: cy + 166 };
  const go = cardButton(scene, press, goAt.x, goAt.y, GO_R, GO_GREEN, 'go', () => {
    spec.onTap();
    spec.onGo();
  });
  card.add(go);
  if (!spec.calm) scene.tweens.add({ targets: go[0], alpha: { from: 1, to: 0.86 }, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  card.add(
    cardButton(scene, press, stayAt.x, stayAt.y, 50, STAY_BLUE, 'stay', () => {
      spec.onTap();
      spec.onStay();
    }),
  );

  // The card stays put while a map scrolls. Each child is pinned by hand: Phaser hit-tests a
  // child by its own scroll factor (so unpinned buttons drift away from their pictures), and
  // the container's own "update children" switch skips objects that still hold the default.
  card.setScrollFactor(0);
  for (const child of card.list) (child as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
  // Fade in from part-way: Phaser does not hit-test anything drawn at alpha 0, so a card
  // starting there could not be tapped until its tween had run (a stalled clock never runs it).
  card.setAlpha(0.4);
  scene.tweens.add({ targets: card, alpha: 1, duration: 160 });
  return { container: card, goAt, stayAt };
}

/**
 * A tap on the card is a press that went down on one of its things and came up on the same one.
 *
 * The card can open while a finger is still down: a sign the guide already stands at opens it on
 * the press, with no walk first. That finger then lifts over the shade. Acting on any lift, the
 * shade took it for "not now" and the card closed the moment it opened, every time, so a child
 * could not open a game again from where she stood (backlog t-102, 2026-12-26). The same lift
 * over the go button would have gone in unasked.
 */
class CardPress {
  private on: Phaser.GameObjects.GameObject | null = null;

  tap(target: Phaser.GameObjects.GameObject, act: () => void): void {
    target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      this.on = target;
    });
    target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      const tapped = this.on === target;
      this.on = null;
      if (tapped) act();
    });
  }
}

/** A round button's face: its shadow, its color and a white ring. `k` scales the shadow and the ring (1 on this card). */
function roundFace(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, k = 1): void {
  g.fillStyle(0x000000, 0.18).fillCircle(x, y + 6 * k, r);
  g.fillStyle(color, 1).fillCircle(x, y, r);
  g.lineStyle(Math.max(4, 6 * k), 0xffffff, 0.95).strokeCircle(x, y, r - 6 * k);
  g.fillStyle(0xffffff, 1);
}

/**
 * The picture of "go": a green round button with a white ring and a white play triangle. This
 * card draws it, and so does the map's place card (MapScene), so "go there" is one picture
 * everywhere a child meets it (founder play-test 2026-12-22: the map card's footprints and
 * arrow on a green bar read as nothing in particular).
 */
export function drawGoButton(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
  roundFace(g, x, y, r, GO_GREEN, r / GO_R);
  g.fillTriangle(x - r * 0.26, y - r * 0.42, x - r * 0.26, y + r * 0.42, x + r * 0.46, y);
}

/**
 * A round button with a picture and no words: a forward arrow for go, a turn-back arrow for
 * stay (not a cross, which children read as "wrong"). They differ by size, shape and place,
 * not only by color.
 */
function cardButton(scene: Phaser.Scene, press: CardPress, x: number, y: number, r: number, color: number, kind: 'go' | 'stay', action: () => void): Phaser.GameObjects.GameObject[] {
  const g = scene.add.graphics();
  if (kind === 'go') drawGoButton(g, x, y, r);
  else {
    roundFace(g, x, y, r, color);
    // A U-turn: an arc open to the left with an arrowhead on its lower end.
    g.lineStyle(9, 0xffffff, 1);
    g.beginPath();
    g.arc(x + r * 0.04, y, r * 0.34, -Math.PI / 2, Math.PI / 2, false);
    g.strokePath();
    g.lineBetween(x + r * 0.04, y - r * 0.34, x - r * 0.3, y - r * 0.34);
    g.fillTriangle(x - r * 0.42, y + r * 0.34, x + r * 0.06, y + r * 0.08, x + r * 0.06, y + r * 0.6);
  }
  const hit = scene.add.zone(x, y, Math.max(2 * r, 112), Math.max(2 * r, 112)).setInteractive({ useHandCursor: true }).setName(`card-${kind}`);
  press.tap(hit, action);
  mirror(scene, hit, { label: kind === 'go' ? 'Go in' : 'Stay here', order: FOCUS.modal + 10 });
  return [g, hit];
}
