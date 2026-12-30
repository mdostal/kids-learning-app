import Phaser from 'phaser';
import { Dreidel, LETTERS, type DreidelHint, type Letter, type Move } from '../../core/hanukkah/dreidel';
import { Palette } from '../../core/palette';
import { line, lineGroup } from '../../content';
import { markState } from '../../services';
import { Tex } from '../textures';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { CARD, cardFor, DREIDEL, DREIDEL_FACE, myCoin, POT } from './layout';

const LETTER_TEX: Readonly<Record<Letter, string>> = {
  nun: Tex.LetterNun,
  gimel: Tex.LetterGimel,
  hei: Tex.LetterHei,
  shin: Tex.LetterShin,
};

const NAME: Readonly<Record<Letter, string>> = {
  nun: line('hanukkah.dreidel.letter.nun'),
  gimel: line('hanukkah.dreidel.letter.gimel'),
  hei: line('hanukkah.dreidel.letter.hei'),
  shin: line('hanukkah.dreidel.letter.shin'),
};

/** What a letter means, and which picture to tap: Easy says it every time; it is also the hint. */
const MEANS: Readonly<Record<Letter, string>> = {
  nun: line('hanukkah.dreidel.means.nun'),
  gimel: line('hanukkah.dreidel.means.gimel'),
  hei: line('hanukkah.dreidel.means.hei'),
  shin: line('hanukkah.dreidel.means.shin'),
};

const SPIN_MS = 1100;

/**
 * Spin the dreidel (rules: src/core/hanukkah/dreidel.ts): tap to spin, hear
 * the letter, then tap the picture of what it means. We play for chocolate
 * coins (gelt), shown in the pot and in a row along the bottom.
 */
export class DreidelView implements ActivityView {
  private readonly rules: Dreidel;
  private readonly dreidel: Phaser.GameObjects.Container;
  private readonly letter: Phaser.GameObjects.Image;
  private readonly coins: Phaser.GameObjects.Image[] = [];
  private cards: Phaser.GameObjects.Container[] = [];
  private spinning = false;

  constructor(private readonly host: ActivityScene) {
    const scene = host;
    this.rules = new Dreidel(host.mode, host.rng);

    scene.add.image(POT.x, POT.y, Tex.Bowl).setName('pot');
    const body = scene.add.image(0, 0, Tex.Dreidel);
    this.letter = scene.add.image(DREIDEL_FACE.x - DREIDEL.x, DREIDEL_FACE.y - DREIDEL.y, LETTER_TEX.gimel).setVisible(false);
    this.dreidel = scene.add
      .container(DREIDEL.x, DREIDEL.y, [body, this.letter])
      .setSize(200, 270)
      .setName('dreidel')
      .setInteractive({ useHandCursor: true });
    this.dreidel.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.spin());

    this.drawCoins();
    this.mark();
  }

  /** The view talks in steps (start), so the panel has no intro of its own to say. */
  intro(): string[] {
    return [];
  }

  start(): void {
    this.host.instruct(line('hanukkah.dreidel.start'));
  }

  private spin(): void {
    if (this.spinning) return;
    if (this.rules.phase === 'move') {
      // Already landed: remind what to do with this letter.
      this.host.say(this.rules.mode !== 'hard' && this.rules.letter ? MEANS[this.rules.letter] : line('hanukkah.dreidel.what'));
      return;
    }
    if (this.rules.phase !== 'spin') return;
    this.rules.spin();
    const landed = this.rules.letter!;
    this.spinning = true;
    this.mark();

    // Whirl: wobble and flick through the letters, then land.
    const scene = this.host;
    let i = 0;
    this.letter.setVisible(true);
    const flick = scene.time.addEvent({
      delay: 110,
      loop: true,
      callback: () => {
        this.letter.setTexture(LETTER_TEX[LETTERS[i++ % LETTERS.length]]);
        this.letter.setScale(0.4 + (i % 2) * 0.6, 1);
      },
    });
    // steady-ok: one spin at a time (`spinning`), both ends are fixed (from/to), and the spin ends upright
    scene.tweens.add({ targets: this.dreidel, angle: { from: -14, to: 14 }, duration: 110, yoyo: true, repeat: Math.floor(SPIN_MS / 220) - 1, onComplete: () => this.dreidel.setAngle(0) });
    scene.time.delayedCall(SPIN_MS, () => {
      flick.remove();
      this.dreidel.setAngle(0);
      this.letter.setTexture(LETTER_TEX[landed]).setScale(1);
      this.host.pop(this.letter);
      this.spinning = false;
      const then = this.rules.mode !== 'hard' ? MEANS[landed] : line('hanukkah.dreidel.what');
      this.host.sayThenAsk(NAME[landed], () => this.host.instruct(then));
      this.showCards();
      this.mark();
    });
  }

  private hint = (h: DreidelHint): string =>
    h === 'spin-first' ? line('hanukkah.dreidel.hint.spin-first') : MEANS[h.slice('means-'.length) as Letter];

  private choose(move: Move, card: Phaser.GameObjects.Container): void {
    if (this.spinning) return;
    const fb = this.host.react(this.rules.choose(move), this.hint, card);
    if (fb.kind !== 'right' && fb.kind !== 'done') return;
    this.host.pop(card);
    this.drawCoins();
    this.host.time.delayedCall(250, () => this.clearCards());
    if (fb.kind === 'done') {
      this.host.finish(line('hanukkah.dreidel.miracle'));
    } else {
      this.host.setInstruction(line('hanukkah.dreidel.hint.spin-first'));
      this.host.say(this.pickYes());
    }
    this.mark();
  }

  private pickYes(): string {
    const yes = lineGroup('hanukkah.dreidel.yes.');
    return yes[Math.floor(this.host.rng() * yes.length)];
  }

  private showCards(): void {
    this.clearCards();
    const { choices } = this.rules;
    this.cards = choices.map((move) => {
      const at = cardFor(move, choices);
      const card = this.host.add.container(at.x, at.y, [this.cardBack(), ...movePicture(this.host, move)]);
      card.setSize(CARD.width, CARD.height).setName(`card-${move}`).setInteractive({ useHandCursor: true });
      card.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.choose(move, card));
      card.setScale(0);
      this.host.tweens.add({ targets: card, scale: 1, duration: 260, ease: 'Back.easeOut' });
      return card;
    });
  }

  private clearCards(): void {
    this.cards.forEach((c) => c.destroy());
    this.cards = [];
  }

  private cardBack(): Phaser.GameObjects.Graphics {
    const g = this.host.add.graphics();
    g.fillStyle(Palette.white, 1).fillRoundedRect(-CARD.width / 2, -CARD.height / 2, CARD.width, CARD.height, 24);
    g.lineStyle(6, Palette.ink, 1).strokeRoundedRect(-CARD.width / 2, -CARD.height / 2, CARD.width, CARD.height, 24);
    return g;
  }

  /** Coins in the pot (piled on the rim) and the child's coins (a row at the bottom). */
  private drawCoins(): void {
    this.coins.forEach((c) => c.destroy());
    this.coins.length = 0;
    const { pot, mine } = this.rules.coins;
    for (let i = 0; i < Math.min(pot, 14); i++) {
      const row = Math.floor(i / 7);
      this.coins.push(this.host.add.image(POT.x - 75 + (i % 7) * 25, POT.y - 30 - row * 22, Tex.Gelt).setScale(0.5));
    }
    for (let i = 0; i < Math.min(mine, 24); i++) {
      const at = myCoin(i);
      this.coins.push(this.host.add.image(at.x, at.y, Tex.Gelt).setScale(0.55));
    }
  }

  /** Nothing moves on its own here. */

  private mark(): void {
    const r = this.rules;
    markState('dreidel', `${r.phase}|${this.spinning ? '' : (r.letter ?? '')}|${r.choices.join(',')}|${r.coins.pot},${r.coins.mine}`);
  }
}

/** Pictures, no words: an empty hand, a full hand, a hand with some coins, a coin going into the pot. */
export function movePicture(scene: Phaser.Scene, move: Move): Phaser.GameObjects.Image[] {
  const add = scene.add;
  const hand = () => add.image(0, 28, Tex.Hand);
  const coin = (x: number, y: number) => add.image(x, y, Tex.Gelt).setScale(0.6);
  switch (move) {
    case 'nothing':
      return [hand()];
    case 'take-all':
      return [hand(), coin(-36, 6), coin(0, 0), coin(36, 6), coin(-18, -24), coin(18, -24), coin(0, -48)];
    case 'take-half':
      return [hand(), coin(-20, 6), coin(20, 6)];
    case 'put-one':
      return [coin(-62, -30), add.image(-6, -30, Tex.Arrow).setScale(0.6), add.image(36, 34, Tex.Bowl).setScale(0.45)];
  }
}
