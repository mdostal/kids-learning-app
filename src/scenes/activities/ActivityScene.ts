import Phaser from 'phaser';
import type { Feedback } from '../../core/activity';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import { Palette } from '../../core/palette';
import type { Mode } from '../../core/progress';
import { Tones } from '../../core/sound';
import { SceneKey, type ActivityGame } from '../../core/worlds';
import { line } from '../../content';
import { markState, services, type Services } from '../../services';
import { Tex } from '../textures';
import { ColoringView } from './ColoringView';
import { DreidelView } from './DreidelView';
import { LatkesView } from './LatkesView';
import { CLOSE, GUIDE, PANEL, type Pt } from './layout';
import { MenorahView } from './MenorahView';

export interface ActivityData {
  worldId: string;
  spotId: string;
  game: ActivityGame;
  /** Called after the activity closes; `done` is true if it was finished (the world gives the star). */
  onExit: (done: boolean) => void;
}

/** One activity screen. The scene calls update every frame while it is open. */
export interface ActivityView {
  update(deltaMs: number): void;
}

/** Pending "then" after a line, and a timer that runs it anyway if the voice never reports the end. */
interface Chain {
  id: string;
  run: () => void;
  timer: Phaser.Time.TimerEvent;
}

/**
 * The activity overlay: a card over the (paused) world with one activity on
 * it, Nubbin in the corner and a close button. Every activity follows the same
 * rules (README "Activities"):
 * - a spoken instruction (tap Nubbin to hear it again);
 * - a wrong tap gets a gentle spoken hint and a wiggle, never a failure screen;
 * - finishing shows a big star; tapping it closes the card and the world gives
 *   the star, the sticker and the surprise;
 * - Easy and Hard come from the grown-ups' setting.
 */
export class ActivityScene extends Phaser.Scene {
  svc!: Services;
  mode: Mode = 'easy';
  rng: () => number = Math.random;
  private info!: ActivityData;
  private done = false;
  private exiting = false;
  private instruction: string | null = null;
  private chain: Chain | null = null;
  private view: ActivityView | null = null;
  private guide!: Phaser.GameObjects.Image;
  private talkTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super(SceneKey.Activity);
  }

  init(data: ActivityData): void {
    this.info = data;
    this.done = false;
    this.exiting = false;
    this.instruction = null;
    this.chain = null;
    this.view = null;
  }

  create(): void {
    this.svc = services(this);
    this.mode = this.svc.progress.mode;

    // Dim the world and swallow every tap that misses the card.
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.5).setOrigin(0).setInteractive();
    const card = this.add.graphics();
    card.fillStyle(Palette.wood, 1).fillRoundedRect(PANEL.x - 12, PANEL.y - 12, PANEL.width + 24, PANEL.height + 24, 40);
    card.fillStyle(Palette.cream, 1).fillRoundedRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, 30);

    const close = this.add.image(CLOSE.x, CLOSE.y, Tex.Close).setName('activity-close').setDepth(40).setInteractive({ useHandCursor: true }); // 88x88
    close.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.exit());

    this.addGuide();

    switch (this.info.game) {
      case 'menorah':
        this.view = new MenorahView(this);
        break;
      case 'dreidel':
        this.view = new DreidelView(this);
        break;
      case 'latkes':
        this.view = new LatkesView(this);
        break;
      case 'coloring':
        this.view = new ColoringView(this);
        break;
    }

    this.cameras.main.setAlpha(0);
    this.tweens.add({ targets: this.cameras.main, alpha: 1, duration: 160 });
    markState('activity', this.info.game);
    markState('activityDone', '0');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.chain?.timer.remove();
      this.chain = null;
      this.talkTimer?.remove();
      this.talkTimer = null;
      markState('activity', 'none');
    });
  }

  update(_time: number, delta: number): void {
    this.view?.update(delta);
  }

  /** Nubbin, small in the corner: talks while a line plays; tap to hear the instruction again. */
  private addGuide(): void {
    this.guide = this.add.image(GUIDE.x, GUIDE.y, Tex.Guide).setOrigin(0.5, 1).setScale(0.6).setDepth(30).setName('activity-guide');
    this.guide.setInteractive({ useHandCursor: true }); // 84 x 102 on screen
    this.guide.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      this.tweens.add({ targets: this.guide, y: GUIDE.y - 20, duration: 140, yoyo: true, ease: 'Quad.easeOut' });
      if (this.instruction) this.say(this.instruction);
    });
    const off = this.svc.lines.onSpeak((spokenLine, speaking) => {
      this.showTalking(speaking);
      if (!speaking && this.chain?.id === spokenLine.id) this.flushChain();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  }

  private showTalking(on: boolean): void {
    this.talkTimer?.remove();
    this.talkTimer = null;
    this.guide.setTexture(Tex.Guide);
    if (on) {
      this.talkTimer = this.time.addEvent({
        delay: 180,
        loop: true,
        callback: () => this.guide.setTexture(this.guide.texture.key === Tex.Guide ? Tex.GuideTalk : Tex.Guide),
      });
    }
  }

  /** Speak a line. A line still waiting to be followed by something gets that something first. */
  say(id: string): void {
    this.flushChain();
    this.svc.lines.say(id);
  }

  /** Speak the line that tells the child what to do now; tapping Nubbin repeats it. */
  instruct(id: string): void {
    this.instruction = id;
    this.say(id);
  }

  /** Change what tapping Nubbin repeats, without saying it now. */
  setInstruction(id: string): void {
    this.instruction = id;
  }

  /** Say a line, then (when it ends) say the next one or run a step. Muted or silent: right away. */
  sayThen(id: string, next: string | (() => void)): void {
    this.flushChain();
    const run = typeof next === 'string' ? () => this.say(next) : next;
    if (!this.svc.lines.say(id)) {
      run();
      return;
    }
    // In case a voice never reports the end of the line, go on after a generous guess.
    const words = this.svc.lines.get(id).text.split(/\s+/).length;
    const timer = this.time.delayedCall(1500 + words * 500, () => this.flushChain());
    this.chain = { id, run, timer };
  }

  private flushChain(): void {
    const chain = this.chain;
    if (!chain) return;
    this.chain = null;
    chain.timer.remove();
    chain.run();
  }

  /**
   * Turn a rule's feedback into sound, motion and a spoken hint. Returns the
   * feedback so a view can go on with the right and done cases.
   */
  react<H extends string>(fb: Feedback<H>, hintLine: (hint: H) => string, target?: Phaser.GameObjects.Components.Transform): Feedback<H> {
    if (fb.kind === 'wrong') {
      this.svc.sound.play(Tones.tap);
      this.say(hintLine(fb.hint));
      if (target) this.wiggle(target);
    } else if (fb.kind === 'right' || fb.kind === 'done') {
      this.svc.sound.play(Tones.sparkle);
    }
    return fb;
  }

  /** A gentle side-to-side wiggle: "not that one", without any red or buzz. */
  wiggle(target: Phaser.GameObjects.Components.Transform): void {
    const x = target.x;
    this.tweens.add({ targets: target, x: x + 10, duration: 60, yoyo: true, repeat: 2, onComplete: () => (target.x = x) });
  }

  /** A little pop on a thing the child got right. */
  pop(target: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform): void {
    const sx = target.scaleX;
    const sy = target.scaleY;
    this.tweens.add({ targets: target, scaleX: sx * 1.15, scaleY: sy * 1.15, duration: 110, yoyo: true });
  }

  get isDone(): boolean {
    return this.done;
  }

  /** The activity is finished: say the done line, then the star line, and show the big star. */
  finish(doneLine: string, at: Pt): void {
    if (this.done) return;
    this.done = true;
    this.instruction = line('hanukkah.activity.star');
    this.sayThen(doneLine, line('hanukkah.activity.star'));
    markState('activityDone', '1');
    const star = this.add.image(at.x, at.y, Tex.Star).setDepth(45).setName('activity-star').setScale(0);
    this.tweens.add({ targets: star, scale: 1, duration: 450, ease: 'Back.easeOut' });
    this.tweens.add({ targets: star, angle: { from: -8, to: 8 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    star.setInteractive({ useHandCursor: true }); // 128x124
    star.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.exit());
  }

  /** Close the card. The world gives the star if the activity was finished. */
  exit(): void {
    if (this.exiting) return;
    this.exiting = true;
    this.svc.sound.play(Tones.tap);
    const { onExit } = this.info;
    const done = this.done;
    this.scene.stop();
    onExit(done);
  }
}
