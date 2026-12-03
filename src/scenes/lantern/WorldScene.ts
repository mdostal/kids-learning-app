import Phaser from 'phaser';
import { lineGroup } from '../../content';
import { LANTERN_ASSET_ROOT, LANTERN_ASSETS } from '../../core/lantern/assets';
import { HALO_PAD, paintedPlace, pinAt, type Hotspot, type PaintedPlace } from '../../core/lantern/places';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import type { Line } from '../../core/lines';
import { clampToArea, type Point, type Rect } from '../../core/walk';
import { SPOT_SIGN, type ActivitySpot } from '../../core/worlds';
import type { CritterSpot } from '../../core/activities/finds/everywhere';
import { DEFAULT_SKIN, roundCreature } from '../../lantern/rig';
import { PuppetView } from '../../puppet/phaser/PuppetView';
import { Puppet } from '../../puppet/puppet';
import { parseRig } from '../../puppet/schema';
import { markState } from '../../services';
import { WorldScene, type SpotSign, type TapSpot } from '../WorldScene';
import { haloTexture, paceWords } from './shared';

/** The light round a thing breathes between these; it rests at the dim one once its star is earned. */
const HALO_BRIGHT = 1;
const HALO_DIM = 0.45;

/**
 * A world in the lantern look. A zone with a painted place
 * (`core/lantern/places.ts`) is shown as that place: the painting fills the
 * screen, each game is a thing in it with a soft light round it and its star
 * pinned to its corner, the door and the archway are the ways out, and the
 * guide is the lantern puppet. Everything else (stars, names, the game panel,
 * the critter, the top bar) is the world scene's own.
 *
 * A zone with no painting yet shows the flat view unchanged.
 */
export class LanternWorldScene extends WorldScene {
  private place: PaintedPlace | null = null;
  private hero: PuppetView | null = null;

  override init(data: { worldId?: string; zone?: number; open?: string }): void {
    super.init(data);
    this.place = paintedPlace(this.world.id, this.zone.id) ?? null;
    this.hero = null;
  }

  preload(): void {
    if (!this.place) return;
    for (const asset of LANTERN_ASSETS) {
      if (!this.textures.exists(asset.key)) this.load.image(asset.key, LANTERN_ASSET_ROOT + asset.file);
    }
  }

  protected override get walkArea(): Rect {
    return this.place ? this.place.floor : super.walkArea;
  }

  protected override guideStart(): Point | null {
    return super.guideStart() ?? this.place?.start ?? null;
  }

  protected override drawBackground(): void {
    if (!this.place) return super.drawBackground();
    this.add.image(0, 0, this.place.texture).setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(-10);
  }

  protected override buildPlace(): void {
    markState('place', this.place?.id ?? 'none');
    super.buildPlace();
  }

  /** A soft ring of light round a thing in the painting: the thing itself is what a child taps. */
  private halo(at: Hotspot, index: number): Phaser.GameObjects.Image {
    const img = this.add.image(at.x, at.y, haloTexture(this, at.width, at.height, HALO_PAD)).setDepth(1).setAlpha(HALO_BRIGHT);
    if (!this.calm) this.tweens.add({ targets: img, alpha: { from: HALO_BRIGHT, to: HALO_DIM }, duration: 1300 + index * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return img;
  }

  protected override homeDoor(): TapSpot {
    if (!this.place) return super.homeDoor();
    return { img: this.halo(this.place.wayBack, 0), standAt: this.place.wayBack.standAt };
  }

  protected override zoneSign(side: 'next' | 'back'): TapSpot {
    const at = side === 'next' ? this.place?.wayOn : this.place?.wayBack;
    if (!at) return super.zoneSign(side);
    return { img: this.halo(at, side === 'next' ? 1 : 0), standAt: at.standAt };
  }

  protected override spotSign(spot: ActivitySpot): SpotSign {
    const at = this.place?.spots[spot.id];
    if (!at) return super.spotSign(spot);
    const sign = this.halo(at, 2 + this.zone.activities.indexOf(spot));
    const corner = pinAt(at);
    const pin = this.add.image(corner.x, corner.y, this.emptyStar()).setDepth(2).setScale(SPOT_SIGN.pin.scale);
    const hop = this.calm ? null : this.tweens.add({ targets: pin, y: '-=8', duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const rest = () => {
      hop?.stop();
      pin.setY(corner.y);
      this.tweens.killTweensOf(sign);
      sign.setAlpha(HALO_DIM);
    };
    return { sign, pin, standAt: at.standAt, rest };
  }

  /** A painted room keeps its own look: the star on the thing is the reward, with no flat decorations popping up. */
  protected override addSurprise(spot: ActivitySpot, pop: boolean): void {
    if (!this.place) super.addSurprise(spot, pop);
  }

  /** The shy critter peeks up from under the bottom edge of the screen. */
  protected override critterImage(c: CritterSpot): Phaser.GameObjects.Image {
    if (!this.place) return super.critterImage(c);
    const at = this.place.critter;
    const img = this.add.image(at.x, at.y, `critter-${c.art}`).setDepth(2000);
    img.setScale(Math.min(96 / img.width, 96 / img.height));
    if (!this.calm) this.tweens.add({ targets: img, y: at.y - 16, duration: 500, hold: 900, repeatDelay: 1600, yoyo: true, repeat: -1, ease: 'Back.easeOut' });
    return img;
  }

  /** The lantern puppet walks the floor; the flat guide picture stays as its unseen anchor, so the world scene's own code still knows where the guide is. */
  protected override addGuide(): void {
    super.addGuide();
    const place = this.place;
    if (!place) return;
    this.guide.setVisible(false).disableInteractive().setName('guide-anchor');
    const { floor } = place;
    const bounds = { minX: floor.x, maxX: floor.x + floor.width, minY: floor.y, maxY: floor.y + floor.height, scaleRange: place.guideScale };
    const hero = new PuppetView(this, this.guide.x, this.guide.y, new Puppet(parseRig(roundCreature), DEFAULT_SKIN, { seed: 11 }), { interactive: false, bounds });
    hero.setDepth(hero.y).setName('guide');
    const hello = lineGroup('lantern.hello.');
    hero.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (!this.leaving && !this.svc.lines.speaking) this.say(Phaser.Utils.Array.GetRandom(hello));
    });
    this.hero = hero;
    // The puppet's own mouth moves while a line is spoken; the flat guide's picture bubble stays away.
    this.bubble.setAlpha(0);
    const talk = (spoken: Line | null, speaking: boolean): void => {
      if (speaking && spoken) {
        hero.puppet.say(paceWords(spoken.text));
        hero.puppet.play('talk');
      } else {
        hero.puppet.stop('talk');
      }
    };
    talk(this.svc.lines.speaking, this.svc.lines.speaking !== null);
    const off = this.svc.lines.onSpeak(talk);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      this.hero = null;
    });
  }

  protected override dance(): void {
    if (!this.hero) return super.dance();
    this.hero.puppet.play('cheer');
  }

  protected override walkTo(p: Point, onArrive?: () => void): void {
    if (!this.hero) return super.walkTo(p, onArrive);
    if (this.leaving) return;
    this.callOffOpening();
    const to = clampToArea(p, this.walkArea);
    this.hero.walkTo(to.x, to.y, onArrive);
  }

  override update(time: number, delta: number): void {
    // Leaving happens mid-frame (everything is destroyed), and Phaser still calls update once more.
    if (!this.sys.isActive()) return;
    if (this.hero) {
      this.hero.tick(Math.min(delta / 1000, 1 / 20));
      this.guide.setPosition(this.hero.x, this.hero.y);
      markState('guideAt', `${Math.round(this.hero.x)},${Math.round(this.hero.y)}`);
    }
    super.update(time, delta);
  }
}
