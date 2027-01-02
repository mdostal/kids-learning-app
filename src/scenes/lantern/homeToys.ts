import Phaser from 'phaser';
import { critterKey, FOOTBRIDGE_KEY, HOME_PROP_FRAME, HOME_PROPS_KEY } from '../../core/lantern/assets';
import { ART_MID, ART_SCALE, BRIDGE_ANCHOR, DECK, DECK_AXIS, FOOTBRIDGE_ART, fromArt } from '../../core/lantern/footbridge';
import { CrossingWatch, toyNote, toyRun, voiceLimit, voiceMs, VoiceBudget, type ToyVoice } from '../../core/lantern/foleyToys';
import { HOME_HOUSES, HOME_MAP, toScreen, type Pt } from '../../core/lantern/homeMap';
import type { DevEditableObject } from './devMapOverlay';
import { PropGroup } from './propGroup';
import type { DevPropEdit } from '../../core/lantern/devMapEditor';
import { poseOf, type DevPose } from '../../core/lantern/devMapOps';
import { qualityProfile, type QualityTier } from '../../core/lantern/quality';
import {
  CALM_TWILIGHT_MS,
  dialDegrees,
  DUSK_COLORS,
  DUSK_DEPTH,
  DUSK_FIREFLIES,
  DUSK_STARS,
  duskObjects,
  TWILIGHT_MS,
  TwilightDrift,
  twilightLook,
  type TwilightLook,
} from '../../core/lantern/twilight';
import { StoneSteps } from '../../core/lantern/stoneNotes';
import { ACORN_GAP_MS, ACORN_RUN, ACORN_XYLOPHONE, BEAVER_AT, CHIME_BRIDGE, DIAL_BELL, MAX_ACORNS, plankAt, type ThingPart, type WorldThing } from '../../core/lantern/worldThings';
import {
  BAND_MEMBERS,
  BAND_SONGS,
  FOREST_BAND_ENTER_R,
  FOREST_BAND_LEAVE_R,
  FOREST_BAND_STUMP,
  isInBandCircle,
  notesAtStep,
  type BandMemberDef,
  type BandMemberId,
} from '../../core/lantern/forestBand';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import { Tones, type Tone } from '../../core/sound';
import { createCanvasTexture } from '../canvasTexture';

/** The pre-baked amber glow of a lit window or a firefly (its own colour is painted in, never tinted). */
export const FX_GLOW_AMBER = 'lantern.fx.glow-amber';
const TEX = {
  plank: 'lantern.toy.plank',
  icicle: 'lantern.toy.icicle',
  log: 'lantern.toy.log',
  acorn: 'lantern.toy.acorn',
  post: 'lantern.toy.bell-post',
  sun: 'lantern.toy.bell-sun',
  moon: 'lantern.toy.bell-moon',
  star: 'lantern.toy.star',
  bandStump: 'lantern.toy.band-stump',
  bridgeShadow: 'lantern.toy.bridge-shadow',
  bridgeShade: 'lantern.toy.bridge-shade',
} as const;

/** The longest log of the xylophone (degree 0) and how much shorter each next one is (painting px). */
const LOG_LONG = 80;
const LOG_STEP = 5;
/**
 * The painted frames (home-props.webp, 192 px cells) fill only part of their cell, so each is drawn
 * by the size of what is painted, not of the cell: the share of the cell the log fills across and down.
 */
const LOG_FILL = { x: 76 / 192, y: 177 / 192 } as const;
/**
 * How the logs were drawn before the painted art (b45b7200's parent, founder 12-20: "they were nice,
 * just needed moving"): 15 wide, LOG_LONG down to LOG_LONG - 7 LOG_STEP long, centred on one line,
 * 22 apart, longest on the left. The painted log keeps that look: as long as its note, and 17 wide
 * across its cut end so its rounded side reads as wide as the old flat bar.
 */
const LOG_SHOWN = 17;
/** A stepped-on plank sinks into its shade (the plank's own shape in dark wood, over the picture) and comes back up. */
const PLANK_PRESS = { colour: '#3a2210', alpha: 0.3, ms: 240 } as const;
/** The footbridge's shadow on the snow: its outline softened (`blur`, picture px) in a cool snow-shade, offset (painting px) away from the light. */
const BRIDGE_SHADOW = { x: 3, y: 6, blur: 8, colour: '#4f6390', alpha: 0.42 } as const;
/** The angle a prop group's picture rests at (its group's turn; see PropGroup): a wiggle comes back to it. */
function restAngle(obj: Phaser.GameObjects.Components.Transform & { getData(key: string): unknown }): number {
  const a = obj.getData('restAngle');
  return typeof a === 'number' ? a : 0;
}

/** How many notes the `toyNotes` test hook keeps. */
const NOTES_KEPT = 16;
const BELL_GAP_MS = 180;
/** The stones over the sea are heard under everything else: half as loud as a toy that is tapped. */
const STONE_VOL = 0.5;
/** The beaver's two claps, at half the volume. */
const BEAVER_CLAP: readonly Tone[] = Tones.clap.map((t: Tone) => ({ ...t, vol: (t.vol ?? 1) * 0.5 }));

/**
 * Dusk is for the session only, never saved: it lives as long as the page, so walking into a
 * place and back keeps it (plan §3.3), and every launch starts at day.
 */
const drift = new TwilightDrift();

export interface ToysHost {
  scene: Phaser.Scene;
  play(tones: readonly Tone[]): boolean;
  calm(): boolean;
  tier(): QualityTier;
  /** The doorstep lamp pools (`warmLightPools`), which brighten at dusk. */
  pools(): readonly Phaser.GameObjects.Image[];
  mark(key: string, value: string): void;
  /**
   * Called when a musical WorldThing (`chime-bridge`, `acorn-xylophone`, `dial-bell`) is placed (the baked
   * layout or a Dev Mode drag): `place` maps a point of the thing as drawn to the map, `unplace` back.
   */
  onPlaceThing?(thingId: string, place: (p: Pt) => Pt, unplace: (p: Pt) => Pt, pose: DevPose): void;
}

/**
 * The home map's musical props and bedtime dusk (PANT-2651): the Frosted Chime Footbridge, the
 * Acorn Xylophone and its chute, the sun-and-moon bell and the dusk layers it drifts in. The
 * sound and timing rules are pure and tested in `foleyToys.ts` and `twilight.ts`; this class only
 * draws and plays what they say. The props are drawn in code (plan §6 fallbacks) until their art lands.
 */
export class HomeToys {
  private readonly scene: Phaser.Scene;
  private readonly budget: VoiceBudget;
  private readonly crossing = new CrossingWatch(CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('plank-')).length);
  private readonly parts = new Map<string, Phaser.GameObjects.Image>();
  private notes: string[] = [];
  private acorns = 0;
  private plank: ThingPart | undefined;
  private readonly stones = new StoneSteps();
  /** The footbridge, xylophone (with its band) and bell as groups that move, turn and resize as one. */
  private bridge: PropGroup | null = null;
  private xylo: PropGroup | null = null;
  private bell: PropGroup | null = null;
  private beaver: Phaser.GameObjects.Image | null = null;
  private beaverY = 0;
  /** The painted footbridge (the whole picture) and its shadow on the snow; each plank's shade is its part (see addDeck). */
  private deck: Phaser.GameObjects.Image | null = null;
  private deckShadow: Phaser.GameObjects.Image | null = null;
  private bellPost: Phaser.GameObjects.Image | null = null;
  private bellFace: Phaser.GameObjects.Image | null = null;
  private veil: Phaser.GameObjects.Rectangle | null = null;
  private haze: Phaser.GameObjects.Rectangle | null = null;
  private windows: Phaser.GameObjects.Image[] = [];
  private flicker: { k: number }[] = [];
  private flickerTweens: Phaser.Tweens.Tween[] = [];
  private fireflies: Phaser.GameObjects.Image[] = [];
  private stars: Phaser.GameObjects.Image[] = [];
  private poolDepths = new Map<Phaser.GameObjects.Image, number>();
  private look: TwilightLook = twilightLook(0, 'full');
  private shownLevel = Number.NaN;
  private markedObjects = -1;
  /** Forest Music Circle (Whisper Woods woodland friends autoplaying together around the Acorn Xylophone). */
  private bandSprites = new Map<BandMemberId, { sprite: Phaser.GameObjects.Image; stump: Phaser.GameObjects.Image; baseY: number }>();
  private bandConductor: Phaser.GameObjects.Image | null = null;
  private bandConductorGlow: Phaser.GameObjects.Image | null = null;
  private bandActive = new Set<BandMemberId>(['owlet', 'mouse', 'chick']);
  private bandPlaying = false;
  private bandUserPaused = false;
  private bandSongIdx = 0;
  private bandStep = 0;
  private bandNextAt = 0;
  /** Snow density at this level of dusk (1 by day). */
  snowScale = 1;

  constructor(private readonly host: ToysHost) {
    this.scene = host.scene;
    this.budget = new VoiceBudget(voiceLimit(host.tier(), host.calm()), () => this.scene.time.now);
  }

  /** Make the textures and draw the props. Call once from the scene's `create`. */
  create(): void {
    this.makeTextures();
    this.addBridge();
    this.addXylophone();
    this.addForestBand();
    this.addBell();
    this.setTier(this.host.tier());
    this.notes = [];
    this.host.mark('toyNotes', 'none');
    this.host.mark('voices', '0');
    this.host.mark('voicesDropped', '0');
    this.host.mark('duskMusic', drift.target === 1 ? 'dusk' : 'day');
    this.host.mark('forestBand', 'idle');
    this.shownLevel = Number.NaN;
    this.update(this.scene.time.now, null);
  }

  /** Quality tier switched (or set at start): the voice budget and which dusk layers show. */
  setTier(tier: QualityTier): void {
    this.budget.setMax(voiceLimit(tier, this.host.calm()));
    this.host.mark('duskFx', qualityProfile(tier).twilightFx);
    this.shownLevel = Number.NaN; // re-apply the look for the new tier
  }

  /** A tap on a `'note'` or `'dusk'` thing's part. */
  tap(thing: WorldThing, part: ThingPart): void {
    if (thing.id === DIAL_BELL.id) return this.ringBell();
    if (thing.id === ACORN_XYLOPHONE.id && part.note === undefined) return this.dropAcorn();
    if (part.note === undefined) return;
    this.playNote(thing, part, this.voiceOf(thing, part));
    this.bounce(thing, part);
  }

  /**
   * Every frame: the dusk drift, the Forest Music Circle autoplay, and the footbridge under the
   * guide's feet (`feet`, world screen px, or null while flying). The plank under the feet is
   * checked every frame rather than on each stride, so a quick walk never steps over a 26 px
   * plank without playing it.
   */
  update(now: number, feet: { x: number; y: number } | null): void {
    const level = drift.at(now);
    if (level !== this.shownLevel) this.applyLevel(level);
    if (this.flickerTweens.length && level > 0) this.applyWindows();
    const mapPt = feet ? { x: feet.x / HOME_MAP.scale, y: feet.y / HOME_MAP.scale } : null;
    this.stepForestBand(now, mapPt);
    this.stoneUnderfoot(mapPt);
    const plank = mapPt ? plankAt(this.bridge ? this.bridge.toDrawn(mapPt) : mapPt) : undefined;
    if (plank === this.plank) return;
    this.plank = plank;
    if (!plank || plank.note === undefined) return;
    this.playNote(CHIME_BRIDGE, plank, 'marimba');
    this.bounce(CHIME_BRIDGE, plank);
    if (this.crossing.step(plank.note, now)) this.beaverClaps();
  }

  /**
   * The stones over the sea sound as the guide walks over them (ow-23): a soft bell, each higher than the last. Only a
   * sound under the walk: it holds nothing up, and there is none in Calm.
   */
  private stoneUnderfoot(feet: Pt | null): void {
    const stone = this.stones.step(feet);
    if (!stone || this.host.calm()) return;
    const key = `stones-${stone.crossing}`;
    this.budget.setMax(voiceLimit(this.host.tier(), false));
    if (!this.budget.tryStart(`${key}/${stone.note}`, voiceMs('celesta'))) return;
    this.host.play(toyNote('celesta', stone.note).body.map((t) => ({ ...t, vol: (t.vol ?? 1) * STONE_VOL })));
    this.noted(`${key}:${stone.note}`);
  }

  /** The level of dusk now, 0 (day) to 1. */
  get level(): number {
    return drift.at(this.scene.time.now);
  }

  /** Where the dial is heading: 1 for dusk, 0 for day. */
  get target(): number {
    return drift.target;
  }

  private voiceOf(thing: WorldThing, part: ThingPart): ToyVoice {
    return thing.id === CHIME_BRIDGE.id && part.id.startsWith('icicle-') ? 'celesta' : 'marimba';
  }

  /** One note: its foley always answers, and the note itself rings when the voice budget allows. */
  private playNote(thing: WorldThing, part: ThingPart, voice: ToyVoice): void {
    const calm = this.host.calm();
    const tier = this.host.tier();
    this.budget.setMax(voiceLimit(tier, calm));
    const note = toyNote(voice, part.note ?? 0, part.foley ?? [], { calm, lite: tier === 'lite' });
    if (note.foley.length) this.host.play(note.foley);
    if (this.budget.tryStart(`${thing.id}/${part.id}`, voiceMs(voice))) {
      this.host.play(note.body);
      if (note.partial.length) this.host.play(note.partial);
      this.noted(`${thing.id}/${part.id}:${part.note}`);
    } else {
      this.host.mark('voicesDropped', String(this.budget.dropped));
    }
    this.host.mark('voices', String(this.budget.active));
  }

  /** Data for the tests: the last notes that sounded. */
  private noted(note: string): void {
    this.notes.push(note);
    if (this.notes.length > NOTES_KEPT) this.notes.shift();
    this.host.mark('toyNotes', this.notes.join(' '));
  }

  /** The struck part dips and springs back. */
  private bounce(thing: WorldThing, part: ThingPart): void {
    const img = this.parts.get(`${thing.id}/${part.id}`);
    if (!img) return;
    if (img.getData('press')) return this.press(img);
    const base = img.getData('scaleY') as number;
    this.scene.tweens.killTweensOf(img);
    img.setScale(img.scaleX, base * 0.9);
    this.scene.tweens.add({ targets: img, scaleY: base, duration: 180, ease: 'Back.easeOut' });
  }

  // ── Footbridge ──────────────────────────────────────────────────────────

  private addBridge(): void {
    const s = HOME_MAP.scale;
    const painted = this.scene.textures.exists(FOOTBRIDGE_KEY);
    const hasProps = this.scene.textures.exists(HOME_PROPS_KEY);
    // The deck lies on the ground: everything standing on it draws in front.
    const deckDepth = (DECK.centre.y - 30) * s;
    if (painted) this.addDeck(deckDepth);
    for (const part of CHIME_BRIDGE.parts) {
      const plank = part.id.startsWith('plank-');
      if (plank && painted) continue; // cut from the picture in addDeck
      const at = toScreen(part.at);
      const img = (
        plank
          ? this.scene.add.image(at.x, at.y, TEX.plank).setDisplaySize(18 * s, 56 * s)
          : hasProps
            ? this.scene.add.image(at.x, at.y, HOME_PROPS_KEY, HOME_PROP_FRAME.bridgeIcicle).setDisplaySize(14 * s, 24 * s)
            : this.scene.add.image(at.x, at.y, TEX.icicle).setDisplaySize(9 * s, 18 * s)
      )
        .setOrigin(0.5, plank ? 0.5 : 0)
        // A plank lies along the deck; an icicle hangs straight down from under the front beam, its top tucked behind the picture.
        .setAngle(plank ? DECK.angle : 0)
        .setDepth(plank ? deckDepth + 0.01 * ((part.note ?? 0) + 1) : painted ? deckDepth - 1 : at.y)
        .setName(`toy-${CHIME_BRIDGE.id}-${part.id}`);
      img.setData('scaleY', img.scaleY);
      this.parts.set(`${CHIME_BRIDGE.id}/${part.id}`, img);
    }
    const at = toScreen(BEAVER_AT);
    const beaver = this.scene.add.image(at.x, at.y, critterKey('mole')).setName('toy-beaver');
    beaver.setScale(Math.min(46 / beaver.width, 46 / beaver.height) * 1.1).setOrigin(0.5, 1).setDepth(at.y).setAlpha(0);
    this.beaver = beaver;
    this.beaverY = at.y;
  }

  /**
   * The painted footbridge, laid along its trail (founder 12-20: one solid deck, not a fence or a
   * staircase): its soft shadow, the whole picture, and over each plank that plank's shade, cut from
   * the same picture and clear at rest, which a stepped-on or tapped plank flashes (see press).
   */
  private addDeck(depth: number): void {
    const s = HOME_MAP.scale;
    const { width, height, deck } = FOOTBRIDGE_ART;
    const src = (): CanvasImageSource => this.scene.textures.get(FOOTBRIDGE_KEY).getSourceImage() as CanvasImageSource;
    const pad = BRIDGE_SHADOW.blur * 2;
    // The picture's outline in one flat colour (its shadow softened by drawing it round a small disc of offsets).
    const silhouette = (ctx: CanvasRenderingContext2D, colour: string, blur: number, at: number, w: number, h: number): void => {
      const offsets: [number, number][] = [];
      for (let dy = -blur; dy <= blur; dy += 2) for (let dx = -blur; dx <= blur; dx += 2) if (dx * dx + dy * dy <= blur * blur) offsets.push([dx, dy]);
      ctx.globalAlpha = blur ? 2.5 / offsets.length : 1;
      for (const [dx, dy] of offsets) ctx.drawImage(src(), at + dx, at + dy);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = colour;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    };
    this.paint(TEX.bridgeShadow, width + 2 * pad, height + 2 * pad, (ctx) => silhouette(ctx, BRIDGE_SHADOW.colour, BRIDGE_SHADOW.blur, pad, width + 2 * pad, height + 2 * pad));
    this.paint(TEX.bridgeShade, width, height, (ctx) => silhouette(ctx, PLANK_PRESS.colour, 0, 0, width, height));
    const at = toScreen(DECK.centre);
    // Its soft shadow on the snow, cast down and to the right by the map's upper-left light.
    const shade = toScreen({ x: DECK.centre.x + BRIDGE_SHADOW.x, y: DECK.centre.y + BRIDGE_SHADOW.y });
    this.deckShadow = this.scene.add
      .image(shade.x, shade.y, TEX.bridgeShadow)
      .setOrigin((ART_MID.x + pad) / (width + 2 * pad), (ART_MID.y + pad) / (height + 2 * pad))
      .setScale(ART_SCALE * s)
      .setAngle(DECK.angle)
      .setAlpha(BRIDGE_SHADOW.alpha)
      .setDepth(depth - 2)
      .setName(`toy-${CHIME_BRIDGE.id}-shadow`);
    this.deck = this.scene.add
      .image(at.x, at.y, FOOTBRIDGE_KEY)
      .setOrigin(ART_MID.x / width, ART_MID.y / height)
      .setScale(ART_SCALE * s)
      .setAngle(DECK.angle)
      .setDepth(depth)
      .setName(`toy-${CHIME_BRIDGE.id}-deck`);
    const planks = CHIME_BRIDGE.parts.filter((p) => p.id.startsWith('plank-'));
    for (const [i, part] of planks.entries()) {
      const [l, r] = FOOTBRIDGE_ART.planks[i]!;
      const mid = { x: (l! + r!) / 2, y: ART_MID.y };
      const spot = toScreen(fromArt(mid));
      const img = this.scene.add
        .image(spot.x, spot.y, TEX.bridgeShade)
        .setOrigin(mid.x / width, mid.y / height)
        .setCrop(l!, deck.top, r! - l!, deck.bottom - deck.top)
        .setScale(ART_SCALE * s)
        .setAngle(DECK.angle)
        .setAlpha(0)
        .setDepth(depth + 0.01 * (i + 1))
        .setName(`toy-${CHIME_BRIDGE.id}-${part.id}`);
      img.setData('scaleY', img.scaleY);
      img.setData('press', true);
      this.parts.set(`${CHIME_BRIDGE.id}/${part.id}`, img);
    }
  }

  /** A plank of the painted deck sinks into its shade and comes back up (the picture itself never moves). */
  private press(img: Phaser.GameObjects.Image): void {
    this.scene.tweens.killTweensOf(img);
    img.setAlpha(PLANK_PRESS.alpha);
    this.scene.tweens.add({ targets: img, alpha: 0, duration: PLANK_PRESS.ms, ease: 'Sine.easeOut' });
  }

  /** After a full crossing the beaver on the bank pops up, claps twice and ducks down (calm: a nod, no sound). */
  private beaverClaps(): void {
    const beaver = this.beaver;
    if (!beaver) return;
    const calm = this.host.calm();
    const pops = Number(beaver.getData('pops') ?? 0) + 1;
    beaver.setData('pops', pops);
    this.host.mark('beaver', String(pops));
    this.scene.tweens.killTweensOf(beaver);
    const rest = restAngle(beaver);
    beaver.setY(this.beaverY + 18).setAlpha(0).setAngle(rest);
    // steady-ok: guarded by hand, killTweensOf and the reset to restAngle(beaver) just above; a step of a tweens.chain
    const nod = { angle: rest + (calm ? 8 : 0), duration: 260, yoyo: true, ease: 'Sine.easeInOut' };
    this.scene.tweens.chain({
      targets: beaver,
      tweens: [
        { y: this.beaverY, alpha: 1, duration: 260, ease: 'Back.easeOut' },
        { ...nod, onStart: () => void (calm || this.host.play(BEAVER_CLAP)) },
        { ...nod, onStart: () => void (calm || this.host.play(BEAVER_CLAP)) },
        { y: this.beaverY + 18, alpha: 0, duration: 320, delay: 500, ease: 'Sine.easeIn' },
      ],
    });
  }

  // ── Xylophone and chute ─────────────────────────────────────────────────

  private addXylophone(): void {
    const s = HOME_MAP.scale;
    const hasProps = this.scene.textures.exists(HOME_PROPS_KEY);
    for (const part of ACORN_XYLOPHONE.parts) {
      const log = part.note !== undefined;
      const long = log ? LOG_LONG - part.note! * LOG_STEP : 0;
      // As before the painted art (founder 12-20): bars of falling length, longest on the left, centred on
      // one line like a real xylophone's, each showing LOG_SHOWN wide and `long` long.
      const at = toScreen(part.at);
      const img = (
        hasProps
          ? this.scene.add.image(at.x, at.y, HOME_PROPS_KEY, log ? HOME_PROP_FRAME.xyloLog : HOME_PROP_FRAME.acorn)
          : this.scene.add.image(at.x, at.y, log ? TEX.log : TEX.acorn)
      )
        .setDisplaySize(log ? (hasProps ? LOG_SHOWN / LOG_FILL.x : LOG_SHOWN) * s : 32 * s, log ? (hasProps ? long / LOG_FILL.y : long) * s : 32 * s)
        .setDepth(at.y + long * s * 0.5)
        .setName(`toy-${ACORN_XYLOPHONE.id}-${part.id}`);
      img.setData('scaleY', img.scaleY);
      this.parts.set(`${ACORN_XYLOPHONE.id}/${part.id}`, img);
    }
  }

  /**
   * The basket drops an acorn that hops down the logs, playing degrees 7, 5, 4, 2, 0. A second tap
   * drops another while the first still rolls, up to `MAX_ACORNS` for the tier; past that the
   * basket only knocks.
   */
  private dropAcorn(): void {
    const basket = ACORN_XYLOPHONE.parts.find((p) => p.note === undefined);
    if (!basket) return;
    if (this.acorns >= MAX_ACORNS[this.host.tier()]) {
      this.host.play(toyNote('marimba', 0, ['wood'], { calm: this.host.calm() }).foley);
      return;
    }
    this.acorns++;
    this.host.mark('acorns', String(this.acorns));
    const s = HOME_MAP.scale;
    const placed = (p: Pt): Pt => (this.xylo ? this.xylo.fromDrawn(p) : p);
    const from = toScreen(placed(basket.at));
    const acorn = (
      this.scene.textures.exists(HOME_PROPS_KEY)
        ? this.scene.add.image(from.x, from.y, HOME_PROPS_KEY, HOME_PROP_FRAME.acorn)
        : this.scene.add.image(from.x, from.y, TEX.acorn)
    )
      .setDisplaySize(18 * s, 18 * s)
      .setDepth(from.y + 200);
    const logs = ACORN_RUN.map((deg) => ACORN_XYLOPHONE.parts.find((p) => p.note === deg)).filter((p): p is ThingPart => Boolean(p));
    this.scene.tweens.chain({
      targets: acorn,
      tweens: [
        ...logs.map((log) => {
          const at = toScreen(placed(log.at));
          return {
            x: at.x,
            y: at.y - 10 * s,
            duration: ACORN_GAP_MS,
            ease: 'Quad.easeIn',
            onComplete: () => {
              this.playNote(ACORN_XYLOPHONE, log, 'marimba');
              this.bounce(ACORN_XYLOPHONE, log);
            },
          };
        }),
        { y: '+=24', alpha: 0, duration: 300, ease: 'Sine.easeIn' },
      ],
      onComplete: () => {
        acorn.destroy();
        this.acorns--;
        this.host.mark('acorns', String(this.acorns));
      },
    });
  }

  // ── Forest Music Circle (woodland friends autoplaying together) ─────────

  private addForestBand(): void {
    const s = HOME_MAP.scale;
    const hasProps = this.scene.textures.exists(HOME_PROPS_KEY);
    this.bandSprites.clear();

    // Conductor Stump: tap to cycle song or toggle the woodland jam on/off
    const stumpAt = toScreen(FOREST_BAND_STUMP);
    this.bandConductorGlow = this.scene.add
      .image(stumpAt.x, stumpAt.y - 4 * s, FX_GLOW_AMBER)
      .setDisplaySize(76 * s, 76 * s)
      .setDepth(stumpAt.y - 1)
      .setAlpha(0.28)
      .setName('toy-forest-band-glow');

    const stump = (
      hasProps
        ? this.scene.add.image(stumpAt.x, stumpAt.y, HOME_PROPS_KEY, HOME_PROP_FRAME.bandStump).setDisplaySize(54 * s, 54 * s)
        : this.scene.add.image(stumpAt.x, stumpAt.y, TEX.bandStump).setDisplaySize(44 * s, 38 * s)
    )
      .setOrigin(0.5, 0.82)
      .setDepth(stumpAt.y)
      .setName('toy-forest-band-stump')
      .setInteractive({ useHandCursor: true });

    stump.on(Phaser.Input.Events.POINTER_DOWN, (_p: unknown, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.onConductorTap();
    });
    this.bandConductor = stump;

    // Three woodland musicians perched on stumps around the Acorn Xylophone
    for (const member of BAND_MEMBERS) {
      const at = toScreen(member.at);
      const seat = (
        hasProps
          ? this.scene.add.image(at.x, at.y + 10 * s, HOME_PROPS_KEY, HOME_PROP_FRAME.hollowStump).setDisplaySize(34 * s, 30 * s)
          : this.scene.add.image(at.x, at.y + 8 * s, TEX.bandStump).setDisplaySize(32 * s, 22 * s)
      )
        .setOrigin(0.5, 0.72)
        .setDepth(at.y - 2)
        .setAlpha(0.95);

      const key = critterKey(member.critter);
      const sprite = this.scene.add
        .image(at.x, at.y, key)
        .setOrigin(0.5, 0.85)
        .setDepth(at.y)
        .setName(`toy-band-${member.id}`)
        .setInteractive({ useHandCursor: true });
      const targetH = 44 * s;
      sprite.setScale(Math.min(targetH / Math.max(1, sprite.width), targetH / Math.max(1, sprite.height)));
      sprite.on(Phaser.Input.Events.POINTER_DOWN, (_p: unknown, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.toggleBandMember(member);
      });
      this.bandSprites.set(member.id, { sprite, stump: seat, baseY: at.y });
    }
  }

  private onConductorTap(): void {
    const now = this.scene.time.now;
    if (!this.bandPlaying) {
      this.bandPlaying = true;
      this.bandUserPaused = false;
      this.bandStep = 0;
      this.bandNextAt = now;
      if (this.bandActive.size === 0) {
        for (const m of BAND_MEMBERS) this.bandActive.add(m.id);
        this.syncBandVisuals();
      }
    } else {
      // Advance to next song; after the last song, pause gracefully so kids can enjoy quiet too
      if (this.bandSongIdx + 1 < BAND_SONGS.length) {
        this.bandSongIdx++;
        this.bandStep = 0;
        this.bandNextAt = now;
      } else {
        this.bandSongIdx = 0;
        this.bandPlaying = false;
        this.bandUserPaused = true;
      }
    }
    this.syncBandVisuals();
    // Friendly tactile bounce on the stump
    if (this.bandConductor) {
      this.scene.tweens.killTweensOf(this.bandConductor);
      const rest = restAngle(this.bandConductor);
      this.bandConductor.setAngle(rest - 6);
      this.scene.tweens.add({ targets: this.bandConductor, angle: rest, duration: 240, ease: 'Back.easeOut' });
    }
    const song = BAND_SONGS[this.bandSongIdx]!;
    this.host.mark('forestBand', this.bandPlaying ? `playing:${song.id}` : 'idle');
  }

  private toggleBandMember(member: BandMemberDef): void {
    const now = this.scene.time.now;
    if (this.bandActive.has(member.id) && this.bandActive.size > 1) {
      this.bandActive.delete(member.id);
    } else {
      this.bandActive.add(member.id);
      if (!this.bandPlaying) {
        this.bandPlaying = true;
        this.bandUserPaused = false;
        this.bandNextAt = now + 260;
      }
      // Play an immediate cheerful solo note when tapped into the band!
      this.playBandNote(member, member.id === 'owlet' ? 7 : member.id === 'mouse' ? 4 : 2);
    }
    this.syncBandVisuals();
    const song = BAND_SONGS[this.bandSongIdx]!;
    this.host.mark('forestBand', this.bandPlaying ? `playing:${song.id}` : 'idle');
  }

  private syncBandVisuals(): void {
    for (const member of BAND_MEMBERS) {
      const rec = this.bandSprites.get(member.id);
      if (!rec) continue;
      rec.sprite.setAlpha(this.bandActive.has(member.id) ? 1 : 0.48);
    }
    if (this.bandConductorGlow) {
      this.bandConductorGlow.setAlpha(this.bandPlaying ? 0.55 : 0.16);
    }
  }

  private stepForestBand(now: number, mapPt: Pt | null): void {
    if (mapPt) {
      if (!this.bandPlaying && !this.bandUserPaused && isInBandCircle(this.xylo ? this.xylo.toDrawn(mapPt) : mapPt, undefined, FOREST_BAND_ENTER_R)) {
        this.bandPlaying = true;
        this.bandStep = 0;
        this.bandNextAt = now + 180;
        this.syncBandVisuals();
        const song = BAND_SONGS[this.bandSongIdx]!;
        this.host.mark('forestBand', `playing:${song.id}`);
      } else if ((this.bandPlaying || this.bandUserPaused) && !isInBandCircle(this.xylo ? this.xylo.toDrawn(mapPt) : mapPt, undefined, FOREST_BAND_LEAVE_R)) {
        this.bandPlaying = false;
        this.bandUserPaused = false;
        this.syncBandVisuals();
        this.host.mark('forestBand', 'idle');
      }
    }

    if (!this.bandPlaying || now < this.bandNextAt) return;
    const song = BAND_SONGS[this.bandSongIdx]!;
    const stepMs = this.host.calm() ? Math.round(song.stepMs * 1.28) : song.stepMs;
    this.bandNextAt = now + stepMs;

    const hits = notesAtStep(song, this.bandStep, this.bandActive);
    this.bandStep = (this.bandStep + 1) % 16;
    for (const hit of hits) {
      this.playBandNote(hit.member, hit.degree);
    }
  }

  private playBandNote(member: BandMemberDef, degree: number): void {
    const calm = this.host.calm();
    const tier = this.host.tier();
    this.budget.setMax(voiceLimit(tier, calm));
    const note = toyNote(member.voice, degree, member.foley, { calm, lite: tier === 'lite' });
    const soften = (tones: readonly Tone[]): Tone[] => tones.map((t) => ({ ...t, vol: (t.vol ?? 1) * 0.56 }));
    if (this.budget.tryStart(`forest-band/${member.id}`, voiceMs(member.voice))) {
      this.host.play(soften(note.body));
      if (note.partial.length) this.host.play(soften(note.partial));
      this.host.mark('voices', String(this.budget.active));
    }

    // Bounce the musician sprite & matching xylophone log (when Mouse strikes a birch bar)
    const rec = this.bandSprites.get(member.id);
    if (rec) {
      this.scene.tweens.killTweensOf(rec.sprite);
      const rest = restAngle(rec.sprite);
      rec.sprite.setY(rec.baseY).setAngle(rest);
      this.scene.tweens.add({
        targets: rec.sprite,
        y: rec.baseY - (calm ? 4 : 9),
        angle: rest + (degree % 2 === 0 ? -5 : 5),
        duration: 120,
        // steady-ok: guarded by hand, killTweensOf and the reset to rec.baseY and restAngle(rec.sprite) just above
        yoyo: true,
        ease: 'Sine.easeOut',
        onComplete: () => rec.sprite.setAngle(rest),
      });
      if (!calm) this.floatBandNote(rec.sprite.x, rec.baseY - 34, member.noteColor, degree);
    }

    if (member.id === 'mouse') {
      const logPart = ACORN_XYLOPHONE.parts.find((p) => p.note === degree);
      if (logPart) this.bounce(ACORN_XYLOPHONE, logPart);
    }
  }

  private floatBandNote(x: number, y: number, color: string, degree: number): void {
    const glyph = degree % 2 === 0 ? '♪' : '♫';
    const noteTxt = this.scene.add
      .text(x + (degree % 3 - 1) * 6, y, glyph, {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color,
        stroke: '#3a2415',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(y + 400);
    this.scene.tweens.add({
      targets: noteTxt,
      y: y - 34,
      x: noteTxt.x + (degree % 2 === 0 ? 10 : -10),
      alpha: 0,
      duration: 760,
      ease: 'Sine.easeOut',
      onComplete: () => noteTxt.destroy(),
    });
  }

  // ── The sun-and-moon bell and dusk ──────────────────────────────────────

  private addBell(): void {
    const s = HOME_MAP.scale;
    const part = DIAL_BELL.parts[0]!;
    const at = toScreen(part.at);
    const foot = at.y + 26 * s;
    const hasProps = this.scene.textures.exists(HOME_PROPS_KEY);
    if (hasProps) {
      this.bellPost = this.scene.add
        .image(at.x + 8 * s, foot + 4 * s, HOME_PROPS_KEY, HOME_PROP_FRAME.dialPost)
        .setOrigin(0.5, 1)
        .setDisplaySize(54 * s, 64 * s)
        .setDepth(foot);
      this.bellFace = this.scene.add
        .image(at.x - 4 * s, at.y - 6 * s, HOME_PROPS_KEY, drift.target === 1 ? HOME_PROP_FRAME.dialMoon : HOME_PROP_FRAME.dialSun)
        .setDisplaySize(36 * s, 36 * s)
        .setDepth(foot + 1)
        .setName('toy-dial-bell');
    } else {
      this.bellPost = this.scene.add.image(at.x, foot, TEX.post).setOrigin(0.5, 1).setDisplaySize(8 * s, 34 * s).setDepth(foot);
      this.bellFace = this.scene.add
        .image(at.x, at.y - 4 * s, drift.target === 1 ? TEX.moon : TEX.sun)
        .setDisplaySize(30 * s, 30 * s)
        .setDepth(foot + 1)
        .setName('toy-dial-bell');
    }
  }

  /**
   * Handles for the Sun/Moon Bell, the Frosted Chime Footbridge and the Acorn Xylophone (with its band):
   * each moves, turns and resizes as one piece, its tap area and plank/band hit tests with it. The
   * footbridge lies flat on the snow, so it also turns on the ground (`ground`), about the middle of its deck. The
   * baked layout (`layout`, devMapBaked.json `props`) is applied here on every host; Dev Mode drags the
   * same handles. Call once, after `create`.
   */
  getDevObjects(layout?: Readonly<Record<string, DevPropEdit>>): DevEditableObject[] {
    const out: DevEditableObject[] = [];
    const centre = (parts: readonly ThingPart[]): Pt => ({
      x: Math.round(parts.reduce((acc, p) => acc + p.at.x, 0) / Math.max(1, parts.length)),
      y: Math.round(parts.reduce((acc, p) => acc + p.at.y, 0) / Math.max(1, parts.length)),
    });
    const handleFor = (id: string, label: string, thing: WorldThing, group: PropGroup, radius: number, flat?: { axis: Pt }): DevEditableObject => {
      const handle: DevEditableObject = {
        id,
        kind: 'prop',
        label,
        pt: { x: group.centre.x, y: group.centre.y },
        pose: { rotation: 0, scale: 1, ground: 0 },
        radius,
        can: { rotate: true, scale: true, ground: Boolean(flat) },
        axis: flat?.axis,
        middle: () => group.middle,
        moveTo: (pt) => {
          handle.pt = { x: pt.x, y: pt.y };
          this.placeGroup(thing, group, { ...group.pose, x: pt.x, y: pt.y });
        },
        transform: (t) => {
          const ground = flat ? (t.ground ?? 0) : 0;
          handle.pose = { rotation: t.rotation, scale: t.scale, ground };
          this.placeGroup(thing, group, { ...group.pose, rotation: t.rotation, scale: t.scale, ground });
        },
      };
      const baked = layout?.[id];
      if (baked) {
        const pose = poseOf(baked);
        if (!flat) delete pose.ground;
        handle.pt = { x: pose.x, y: pose.y };
        handle.pose = { rotation: pose.rotation, scale: pose.scale, ground: pose.ground ?? 0 };
        this.placeGroup(thing, group, pose);
      }
      return handle;
    };

    // 1. Sun/Moon twilight dial bell (post and face).
    if (this.bellFace) {
      this.bell ??= this.makeGroup(DIAL_BELL.parts[0]!.at, undefined, (g) => {
        g.add(this.bellPost);
        g.add(this.bellFace);
      });
      out.push(handleFor('dial-bell', 'Sun/Moon Bell', DIAL_BELL, this.bell, 34));
    }

    // 2. Frosted Chime Footbridge: the painted deck, its planks, the icicles and the beaver on the bank.
    const bridgeParts = CHIME_BRIDGE.parts.map((p) => this.parts.get(`${CHIME_BRIDGE.id}/${p.id}`)).filter((v): v is Phaser.GameObjects.Image => Boolean(v));
    if (bridgeParts.length > 0) {
      // Placed by its anchor (where the baked pose puts it) and turned about the middle of its deck.
      this.bridge ??= this.makeGroup(BRIDGE_ANCHOR, DECK.centre, (g) => {
        // The shadow lies on the snow with the deck, cast the same way whichever way the bridge is aimed.
        g.add(this.deckShadow, { castFrom: DECK.centre });
        g.add(this.deck);
        // The planks lie flat with the deck; an icicle hangs straight down from the beam and the beaver stands on the bank.
        for (const part of CHIME_BRIDGE.parts) {
          g.add(this.parts.get(`${CHIME_BRIDGE.id}/${part.id}`), { stance: part.hangs ? 'hung' : 'flat' });
        }
        g.add(this.beaver, { drawnY: this.beaverY, stance: 'standing', onPlace: (at) => (this.beaverY = at.y) });
      });
      out.push(handleFor('chime-bridge', 'Chime Footbridge', CHIME_BRIDGE, this.bridge, 64, { axis: DECK_AXIS }));
    }

    // 3. Acorn Xylophone and the Forest Music Circle (logs, basket, conductor stump and the band on its stumps).
    const xyloParts = ACORN_XYLOPHONE.parts.map((p) => this.parts.get(`${ACORN_XYLOPHONE.id}/${p.id}`)).filter((v): v is Phaser.GameObjects.Image => Boolean(v));
    if (xyloParts.length > 0) {
      this.xylo ??= this.makeGroup(centre(ACORN_XYLOPHONE.parts), undefined, (g) => {
        for (const img of xyloParts) g.add(img);
        g.add(this.bandConductor);
        g.add(this.bandConductorGlow);
        for (const rec of this.bandSprites.values()) {
          g.add(rec.sprite, { drawnY: rec.baseY, onPlace: (at) => (rec.baseY = at.y) });
          g.add(rec.stump);
        }
      });
      out.push(handleFor('acorn-xylophone', 'Acorn Xylophone & Band', ACORN_XYLOPHONE, this.xylo, 58));
    }
    return out;
  }

  private makeGroup(centre: Pt, pivot: Pt | undefined, fill: (g: PropGroup) => void): PropGroup {
    const g = new PropGroup(centre, pivot);
    fill(g);
    return g;
  }

  /** Put a musical thing's group where `pose` says, and tell the scene so its tap area follows. */
  private placeGroup(thing: WorldThing, group: PropGroup, pose: DevPose): void {
    group.place(pose);
    this.host.onPlaceThing?.(thing.id, (p) => group.fromDrawn(p), (p) => group.toDrawn(p), group.pose);
  }

  /** The bell rings down to dusk (4, 2, 0) or up to day (0, 2, 4), its face turns over, and the map drifts. */
  private ringBell(): void {
    const now = this.scene.time.now;
    const calm = this.host.calm();
    const target = drift.flip(now, calm ? CALM_TWILIGHT_MS : TWILIGHT_MS);
    this.host.play(toyRun('celesta', dialDegrees(target), BELL_GAP_MS, { calm }));
    this.host.mark('duskMusic', target === 1 ? 'dusk' : 'day');
    const face = this.bellFace;
    if (face) {
      const w = face.scaleX;
      const hasProps = this.scene.textures.exists(HOME_PROPS_KEY);
      this.scene.tweens.killTweensOf(face);
      this.scene.tweens.chain({
        targets: face,
        tweens: [
          {
            scaleX: 0,
            duration: 160,
            ease: 'Sine.easeIn',
            onComplete: () => {
              if (hasProps) face.setTexture(HOME_PROPS_KEY, target === 1 ? HOME_PROP_FRAME.dialMoon : HOME_PROP_FRAME.dialSun);
              else face.setTexture(target === 1 ? TEX.moon : TEX.sun);
            },
          },
          { scaleX: w, duration: 160, ease: 'Sine.easeOut' },
        ],
      });
    }
  }

  /** Show the dusk for `level`: the layers are made the first time dusk is needed, then only shown, hidden and faded. */
  private applyLevel(level: number): void {
    const tier = this.host.tier();
    const fx = qualityProfile(tier).twilightFx;
    const look = twilightLook(level, fx);
    this.look = look;
    this.shownLevel = level;
    this.snowScale = look.snow;
    this.host.mark('twilight', level.toFixed(2));
    if (level > 0) this.makeDusk(fx === 'full');
    const on = level > 0;
    this.veil?.setVisible(on).setAlpha(look.veil);
    this.haze?.setVisible(on).setAlpha(look.haze);
    for (const w of this.windows) w.setVisible(on);
    this.applyWindows();
    for (const t of this.flickerTweens) {
      if (look.flicker && t.paused) t.resume();
      else if (!look.flicker && !t.paused) t.pause();
    }
    for (const f of this.fireflies) f.setVisible(look.fireflies > 0).setAlpha(look.fireflies);
    for (const st of this.stars) st.setVisible(look.stars > 0).setAlpha(look.stars * 0.9);
    // The doorstep pools draw above the veil at dusk, so they light the darkened snow.
    for (const pool of this.host.pools()) {
      if (!this.poolDepths.has(pool)) this.poolDepths.set(pool, pool.depth);
      if (on && look.pools > 0) pool.setDepth(DUSK_DEPTH + 2).setAlpha(look.pools);
      else pool.setDepth(this.poolDepths.get(pool)!).setAlpha(0.32);
    }
    const shown = on ? duskObjects(look, this.windows.length) : 0;
    if (shown !== this.markedObjects) this.host.mark('duskObjects', String((this.markedObjects = shown)));
  }

  private applyWindows(): void {
    const base = this.look.windows;
    for (let i = 0; i < this.windows.length; i++) {
      const k = this.look.flicker ? (this.flicker[i]?.k ?? 0) : 0;
      this.windows[i]!.setAlpha(Math.max(0, Math.min(1, base + k * 0.06 * (base > 0 ? 1 : 0))));
    }
  }

  private makeDusk(full: boolean): void {
    const scene = this.scene;
    if (!this.veil) {
      this.veil = scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, DUSK_COLORS.veil, 1).setOrigin(0).setScrollFactor(0).setDepth(DUSK_DEPTH).setName('dusk-veil');
      this.haze = scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, DUSK_COLORS.haze, 1).setOrigin(0).setScrollFactor(0).setDepth(DUSK_DEPTH + 1).setName('dusk-haze');
      const s = HOME_MAP.scale;
      for (const house of HOME_HOUSES) {
        for (const pane of house.windows) {
          const at = toScreen(pane);
          this.windows.push(scene.add.image(at.x, at.y, FX_GLOW_AMBER).setDisplaySize(34 * s, 34 * s).setDepth(DUSK_DEPTH + 2).setAlpha(0));
        }
      }
    }
    if (!full || this.flickerTweens.length) return;
    // Rich only, made once: a slow flicker on each window, the fireflies' drift and the stars.
    for (let i = 0; i < this.windows.length; i++) {
      const f = { k: -1 };
      this.flicker.push(f);
      this.flickerTweens.push(scene.tweens.add({ targets: f, k: 1, duration: 2400 + Math.random() * 1200, delay: Math.random() * 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    }
    for (let i = 0; i < DUSK_FIREFLIES; i++) {
      const x = 60 + Math.random() * (GAME_WIDTH - 120);
      const y = GAME_HEIGHT * 0.3 + Math.random() * GAME_HEIGHT * 0.6;
      const fly = scene.add.image(x, y, FX_GLOW_AMBER).setDisplaySize(16, 16).setScrollFactor(0).setDepth(DUSK_DEPTH + 3).setVisible(false);
      this.fireflies.push(fly);
      this.flickerTweens.push(
        scene.tweens.add({ targets: fly, x: x + (Math.random() - 0.5) * 120, y: y - 20 - Math.random() * 50, duration: 3600 + Math.random() * 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }),
      );
    }
    for (let i = 0; i < DUSK_STARS; i++) {
      const size = 3 + Math.random() * 3;
      this.stars.push(
        scene.add
          .image(20 + Math.random() * (GAME_WIDTH - 40), 8 + Math.random() * GAME_HEIGHT * 0.18, TEX.star)
          .setDisplaySize(size, size)
          .setScrollFactor(0)
          .setDepth(DUSK_DEPTH + 3)
          .setVisible(false),
      );
    }
  }

  // ── Textures (painted in code once; plan §6 fallbacks) ──────────────────

  private makeTextures(): void {
    this.paint(FX_GLOW_AMBER, 64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255, 214, 150, 1)');
      g.addColorStop(0.35, 'rgba(255, 179, 92, 0.75)');
      g.addColorStop(1, 'rgba(255, 179, 92, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    this.paint(TEX.plank, 36, 112, (ctx) => {
      round(ctx, 2, 2, 32, 108, 7, '#8a5a3b');
      round(ctx, 5, 5, 26, 100, 5, '#a8714a');
      ctx.fillStyle = 'rgba(80, 48, 30, 0.45)';
      ctx.fillRect(10, 14, 3, 80);
      ctx.fillRect(22, 26, 3, 70);
      round(ctx, 2, 2, 32, 16, 7, '#f4f8ff'); // snow on the end
    });
    this.paint(TEX.icicle, 18, 36, (ctx) => {
      ctx.fillStyle = '#eaf6ff';
      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.lineTo(17, 0);
      ctx.lineTo(9, 36);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(150, 200, 235, 0.8)';
      ctx.fillRect(8, 2, 2, 24);
    });
    this.paint(TEX.log, 30, 150, (ctx) => {
      round(ctx, 2, 2, 26, 146, 10, '#f3ead6');
      ctx.fillStyle = '#3c3530';
      for (const [y, w] of [[18, 12], [44, 8], [70, 14], [98, 9], [124, 11]] as const) ctx.fillRect(w % 2 ? 4 : 14, y, w, 4);
    });
    this.paint(TEX.acorn, 40, 40, (ctx) => {
      ctx.fillStyle = '#9a5f2c';
      ctx.beginPath();
      ctx.ellipse(20, 24, 13, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5e3b1d';
      ctx.beginPath();
      ctx.ellipse(20, 14, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(18, 2, 4, 8);
    });
    this.paint(TEX.post, 14, 60, (ctx) => round(ctx, 2, 0, 10, 60, 4, '#5e3b1d'));
    this.paint(TEX.sun, 60, 60, (ctx) => {
      ctx.fillStyle = '#c9a23a';
      ctx.beginPath();
      ctx.arc(30, 30, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd45c';
      ctx.beginPath();
      ctx.arc(30, 30, 22, 0, Math.PI * 2);
      ctx.fill();
    });
    this.paint(TEX.moon, 60, 60, (ctx) => {
      ctx.fillStyle = '#3d3f7a';
      ctx.beginPath();
      ctx.arc(30, 30, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f6eec8';
      ctx.beginPath();
      ctx.arc(30, 30, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d3f7a';
      ctx.beginPath();
      ctx.arc(38, 25, 16, 0, Math.PI * 2);
      ctx.fill();
    });
    this.paint(TEX.star, 8, 8, (ctx) => {
      const g = ctx.createRadialGradient(4, 4, 0, 4, 4, 4);
      g.addColorStop(0, 'rgba(255, 252, 230, 1)');
      g.addColorStop(1, 'rgba(255, 252, 230, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 8, 8);
    });
    this.paint(TEX.bandStump, 56, 48, (ctx) => {
      // Soft ground shadow
      ctx.fillStyle = 'rgba(42, 28, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(28, 41, 24, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Bark cylinder
      round(ctx, 8, 14, 40, 26, 8, '#7d502c');
      round(ctx, 12, 16, 32, 22, 6, '#96643a');
      // Wood top ring
      ctx.fillStyle = '#e7cfa1';
      ctx.beginPath();
      ctx.ellipse(28, 14, 21, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b98b54';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(28, 14, 14, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Cozy moss tuft
      ctx.fillStyle = '#659e4c';
      ctx.beginPath();
      ctx.ellipse(14, 34, 7, 4, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // Carved golden eighth note emblem on front
      ctx.fillStyle = '#ffd86b';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♪', 28, 30);
    });
  }

  private paint(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
    if (this.scene.textures.exists(key)) return;
    const tex = createCanvasTexture(this.scene, key, w, h);
    if (!tex) return;
    draw(tex.getContext());
    tex.refresh();
  }
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}
