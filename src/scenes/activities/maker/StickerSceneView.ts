import Phaser from 'phaser';
import { line } from '../../../content';
import { Board } from '../../../core/activities/maker/board';
import { BACKDROPS, sceneTray, SCENE_PROMPTS, stageArea, STAGE, type Backdrop } from '../../../core/activities/maker/levels';
import { Palette } from '../../../core/palette';
import { stickerSlots } from '../../../core/worlds';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { DecorateEngine, TRAY } from './DecorateEngine';
import { stickerKind } from './pieces';
import { drawBackdrop } from './stages';

const PROMPT: Readonly<Record<(typeof SCENE_PROMPTS)[number], string>> = {
  who: line('maker.scene.prompt.who'),
  next: line('maker.scene.prompt.next'),
  name: line('maker.scene.prompt.name'),
  weather: line('maker.scene.prompt.weather'),
};

/** The four place buttons, one above the other in the tray column. */
export const BACKDROP_AT = (i: number): { x: number; y: number } => ({ x: (TRAY.left + TRAY.right) / 2, y: 300 + i * 112 });
export const BACKDROP_SIZE = { width: 190, height: 104 } as const;
const PREVIEW = 0.17;
/** The talking button (an idea for the story; nothing is recorded), bottom left of the scene. */
export const TELL_AT = { x: 130, y: 720 } as const;
export const TELL_SIZE = 96;

/** Spots in the scene for the e2e tests, clear of the talking button. */
export const SCENE_SPOTS = [
  { x: 250, y: 360 },
  { x: 430, y: 360 },
  { x: 610, y: 360 },
  { x: 300, y: 560 },
  { x: 480, y: 560 },
  { x: 660, y: 560 },
] as const;

/**
 * BD-05 Sticker scene. Pick a place (snow, beach, woods or space), then fill
 * it with the stickers earned so far (stars to place while there are none).
 * The talking button gives an idea to tell a grown-up about; it never
 * records anything (README kids-safety rules).
 */
export class StickerSceneView implements ActivityView {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly choosing: Phaser.GameObjects.GameObject[] = [];
  private backdrop: Backdrop = 'snow';
  private chosen = false;
  private prompt = 0;

  constructor(private readonly s: ActivityScene) {
    this.bg = s.add.graphics().setDepth(0);
    drawBackdrop(this.bg, this.backdrop);
    BACKDROPS.forEach((b, i) => {
      const at = BACKDROP_AT(i);
      const card = s.add.graphics().setDepth(30);
      card.fillStyle(Palette.cream, 1).fillRoundedRect(at.x - BACKDROP_SIZE.width / 2, at.y - BACKDROP_SIZE.height / 2, BACKDROP_SIZE.width, BACKDROP_SIZE.height, 16);
      card.lineStyle(3, Palette.snowShade, 1).strokeRoundedRect(at.x - BACKDROP_SIZE.width / 2, at.y - BACKDROP_SIZE.height / 2, BACKDROP_SIZE.width, BACKDROP_SIZE.height, 16);
      // A little picture of the place: the whole backdrop, shrunk into the card.
      const cx = (STAGE.left + STAGE.right) / 2;
      const cy = (STAGE.top + STAGE.bottom) / 2;
      const preview = s.add.graphics({ x: at.x - cx * PREVIEW, y: at.y - cy * PREVIEW }).setScale(PREVIEW).setDepth(31);
      drawBackdrop(preview, b);
      const zone = tapZone(s, at.x, at.y, BACKDROP_SIZE.width, BACKDROP_SIZE.height, () => this.choose(b)).setDepth(33).setName(`backdrop-${b}`);
      this.choosing.push(card, preview, zone);
    });
    s.setTarget(BACKDROP_AT(0).x, BACKDROP_AT(0).y);
    s.setInstruction(line('maker.scene.intro'));
  }

  intro(): string[] {
    return [line('maker.scene.intro')];
  }

  private choose(b: Backdrop): void {
    if (this.s.locked || this.chosen) return;
    this.chosen = true;
    this.backdrop = b;
    for (const o of this.choosing) o.destroy();
    drawBackdrop(this.bg, b);
    markState('backdrop', b);
    this.s.praise();

    const earned = stickerSlots()
      .filter((slot) => this.s.svc.progress.isDone(slot.worldId, slot.activityId))
      .map((slot) => stickerKind(slot.art));
    const tray = sceneTray(earned);
    const next = tray.earned ? line('maker.scene.stickers') : line('maker.scene.empty');
    this.s.setInstruction(next);
    this.s.sayChain([next, line('maker.scene.tell')]);

    const tell = this.s.add.image(TELL_AT.x, TELL_AT.y, Tex.GuideTalk).setDepth(32);
    tell.setScale(TELL_SIZE / Math.max(tell.width, tell.height));
    tapZone(this.s, TELL_AT.x, TELL_AT.y, TELL_SIZE, TELL_SIZE, () => this.tell(tell)).setDepth(33).setName('scene-tell');

    new DecorateEngine(this.s, {
      board: new Board(this.s.mode, (x, y) => stageArea(x, y) && !(Math.abs(x - TELL_AT.x) < TELL_SIZE / 2 + 10 && Math.abs(y - TELL_AT.y) < TELL_SIZE / 2 + 10)),
      tray: tray.kinds.map((kind) => ({ kind })),
      activity: `${this.s.launch.worldId}/${this.s.launch.activityId}`,
      doneLine: line('maker.scene.done'),
      scene: () => ({ backdrop: this.backdrop }),
      onReopen: (scene) => {
        const back = BACKDROPS.find((x) => x === scene.backdrop);
        if (!back) return;
        this.backdrop = back;
        drawBackdrop(this.bg, back);
        markState('backdrop', back);
      },
      spots: SCENE_SPOTS,
    });
  }

  /** The next story idea, in turn. */
  private tell(button: Phaser.GameObjects.Image): void {
    if (this.s.locked) return;
    this.s.pop(button);
    const id = SCENE_PROMPTS[this.prompt % SCENE_PROMPTS.length];
    this.prompt++;
    markState('prompt', id);
    this.s.say(PROMPT[id]);
  }
}
