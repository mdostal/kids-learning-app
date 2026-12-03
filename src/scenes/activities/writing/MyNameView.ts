import Phaser from 'phaser';
import { line } from '../../../content';
import { bannerSlot, BANNER_Y, glyphStrokes, LETTER_AT } from '../../../core/activities/writing/geometry';
import type { TraceItem } from '../../../core/activities/writing/tracing';
import { MyName, nameFor } from '../../../core/activities/writing/words';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { drawLetter, drawWord, wordWidth } from '../letters/draw';
import { nameLine, roundBox } from '../letters/kit';
import { drawLine, glyphLines, TraceRunner } from './kit';

/** L1's letter cards to find the first letter among. */
export const NAME_CARD = 150;
export const nameCardAt = (i: number, n: number): { x: number; y: number } => ({ x: Math.round(LETTER_AT.x + (i - (n - 1) / 2) * 200), y: LETTER_AT.y });

/**
 * My name (WR-19): the child's name is shown along the top and said, and they
 * write it letter by letter. At the end it goes up on a door sign.
 * L1 find the first letter of the name among three, then trace it; L2 trace
 * every letter; L3 write each letter with no model, capital first.
 *
 * The name stays on this device: it is read from the child's profile, drawn
 * here and spoken by the device's own voice (a {name} slot in the line), and
 * this view never stores or sends it. With no name set, the child's badge
 * animal's name stands in, and the grown-up page says where to add one.
 */
export class MyNameView implements ActivityView {
  private readonly a: MyName;
  private readonly runner: TraceRunner;
  private readonly banner: Phaser.GameObjects.Graphics;
  private cards: Phaser.GameObjects.Container[] = [];
  private busy = false;

  constructor(private readonly s: ActivityScene) {
    const child = s.svc.progress.child;
    const style = child.style;
    const { name } = nameFor(child);
    // Said by the device's voice only, never stored by this view.
    s.svc.lines.setSlot('name', name);
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      s.svc.lines.setSlot('name', '');
      markState('pick', '');
    });
    this.a = new MyName(s.mode, s.rng, s.level + 1, name, style);
    s.setInstruction(line('writing.my-name.intro'));
    this.banner = s.add.graphics().setDepth(3);
    this.drawBanner();
    this.runner = new TraceRunner(s, this.a, {
      lead: Boolean(this.a.config.lead),
      doneLine: line('writing.my-name.done'),
      itemLines: (item) => this.letterLines(item),
      itemDone: (item, next) => this.itemDone(item, next),
      free: { yes: line('writing.my-name.shine'), again: line('writing.my-name.again'), model: line('writing.my-name.model') },
    });
    if (this.a.finding) this.showCards();
    else this.runner.begin();
  }

  intro(): string[] {
    const how = this.a.finding ? line('writing.my-name.find') : this.a.config.write === 'free' ? line('writing.my-name.free') : line('writing.my-name.trace');
    return [line('writing.my-name.intro'), line('writing.my-name.name'), how, ...(this.a.finding ? [] : this.letterLines(this.a.item))];
  }

  /** The letter's name, and how it goes when it is traced. */
  private letterLines(item: TraceItem): string[] {
    return item.kind === 'free' ? [nameLine(item.label)] : glyphLines(item, this.a.style);
  }

  /** The name along the top: letters written so far in ink, the rest in silver to copy. */
  private drawBanner(): void {
    const g = this.banner.clear();
    const name = this.a.name;
    const n = name.length;
    for (let i = 0; i < n; i++) {
      const c = bannerSlot(i, n);
      const done = i < this.a.shown.length;
      g.fillStyle(done ? Palette.snow : Palette.white, 1).lineStyle(3, Palette.ink, 1);
      g.fillRoundedRect(c.x - 38, BANNER_Y - 40, 76, 80, 12).strokeRoundedRect(c.x - 38, BANNER_Y - 40, 76, 80, 12);
      const ch = name[i];
      const k = ch === ch.toLowerCase() ? 0.6 : 0.42;
      for (const st of glyphStrokes(ch, { x: c.x, y: BANNER_Y }, k, this.a.style)) drawLine(g, st, 6, done ? Palette.coral : Palette.silver);
    }
  }

  /** L1: three letter cards; the first letter of the name is the one to tap. */
  private showCards(): void {
    const s = this.s;
    // The pen waits until the letter is found.
    s.locked = true;
    const n = this.a.choices.length;
    this.cards = this.a.choices.map((ch, i) => {
      const at = nameCardAt(i, n);
      const g = s.add.graphics();
      roundBox(g, 0, 0, NAME_CARD, NAME_CARD, Palette.cream, Palette.wood, 24);
      drawLetter(g, ch, 0, 0, 1.2);
      const card = s.add.container(at.x, at.y, [g]).setSize(NAME_CARD, NAME_CARD).setName(`letter-${ch}`);
      card.setInteractive({ useHandCursor: true });
      card.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.pick(ch, card));
      return card;
    });
    const right = nameCardAt(this.a.choices.indexOf(this.a.name[0]), n);
    s.setTarget(right.x, right.y);
    markState('pick', `${right.x},${right.y}`);
  }

  private pick(ch: string, card: Phaser.GameObjects.Container): void {
    if (this.busy || !this.a.finding) return;
    const n = this.a.choices.length;
    const first = this.a.name[0];
    const right = nameCardAt(this.a.choices.indexOf(first), n);
    const out = this.a.pick(ch);
    this.s.feedback(out, {
      say: line('writing.my-name.find-again'),
      show: () => this.s.glow(right.x, right.y, NAME_CARD / 2 + 14),
    });
    if (out.verdict === 'wrong') return this.s.shake(card);
    if (out.verdict !== 'right') return;
    this.busy = true;
    markState('pick', '');
    this.s.clearTarget();
    this.s.pop(card);
    this.s.time.delayedCall(500, () => {
      this.cards.forEach((c) => c.destroy());
      this.cards = [];
      this.s.locked = false;
      this.runner.begin();
      this.s.sayChain([line('writing.my-name.found'), ...this.letterLines(this.a.item)]);
    });
  }

  private itemDone(_item: TraceItem, next: () => void): void {
    const s = this.s;
    this.drawBanner();
    const last = this.a.finished >= this.a.items.length;
    if (!last) {
      s.time.delayedCall(1300, () => {
        this.runner.clearPage();
        next();
      });
      return;
    }
    s.time.delayedCall(1200, () => {
      this.runner.clearPage();
      this.doorSign();
      s.sayChain([line('writing.my-name.name')]);
      s.time.delayedCall(1800, next);
    });
  }

  /** The finished name on a wooden door sign. */
  private doorSign(): void {
    const s = this.s;
    const name = this.a.name;
    const g = s.add.graphics();
    const k = Math.min(0.9, 640 / wordWidth(name, 1));
    const w = Math.max(360, wordWidth(name, k) + 120);
    g.lineStyle(6, Palette.woodDark, 1).lineBetween(-60, -150, 0, -100).lineBetween(60, -150, 0, -100);
    g.fillStyle(Palette.gold, 1).fillCircle(0, -150, 10);
    roundBox(g, 0, 0, w, 180, Palette.wood, Palette.woodDark, 26);
    g.fillStyle(Palette.cream, 1).fillRoundedRect(-w / 2 + 20, -70, w - 40, 140, 18);
    drawWord(g, name, 0, 0, k);
    const sign = s.add.container(LETTER_AT.x, LETTER_AT.y + 20, [g]).setName('door-sign').setScale(0);
    s.tweens.add({ targets: sign, scale: 1, duration: 420, ease: 'Back.easeOut' });
    s.tweens.add({ targets: sign, angle: 3, duration: 500, delay: 420, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
  }
}
