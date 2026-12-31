import { readWardrobe, type Wardrobe } from './runway';
import { freshGlobe, parseGlobe, type Globe } from './activities/calm/globe';
import { readDesign, type Design } from './cobbler';
import type { Patch } from './lantern/clinic';
import { motifs, type Motif } from './lantern/picnic';
import { parseClay, type ClaySave } from './lantern/clay';
import { parseCart, type CartSave } from './lantern/floatCart';
import { parseKitchen, type KitchenSave } from './lantern/kitchen';
import { parseMailroom, type MailroomSave } from './lantern/mailroom';
import { parseToymaker, type ToymakerSave } from './lantern/toymaker';
import { parseBouquet, type BouquetSave } from './lantern/bouquet';
import { parseTrain, type TrainSave } from './lantern/train';
import { readJam, type JamSave } from './lantern/bandJam';
import { readGreenhouse, type GreenhouseSave } from './lantern/greenhouse';
import { readCraft, type CraftSave } from './lantern/lanternCraft';
import { readJeweler, type JewelerSave } from './lantern/jeweler';
import { readTheater, type TheaterSave } from './lantern/theater';
import { readQuiltSave, type QuiltSave } from './lantern/quilt';
import { readSandSave, type SandSave } from './lantern/sandcastle';
import { readStargazerSave, type StargazerSave } from './lantern/stargazer';
import { readJournalSave, type JournalSave } from './lantern/fieldJournal';
import { parseOrigami, type OrigamiSave } from './lantern/origami';
import { readKiteSave, type KiteSave } from './lantern/kites';
import { readSalon, type SalonSave } from './lantern/salon';
import { readWeatherSave, type WeatherSave } from './lantern/weather';
/**
 * Progress, kept on this device only (README kids-safety: no accounts, no
 * network, no analytics). One JSON value in localStorage holds up to four
 * children (docs/plan/activities.md section 3). Each child has a badge, an
 * optional first name, the grown-up's settings for them, their stars and
 * stickers ("done"), the "My finds" shelf, and a skill record per activity
 * that the adapting difficulty reads and writes. Bad or missing data loads as
 * a fresh start, never as an error screen; a version 1 record becomes the
 * first child.
 *
 * The methods without a child id (complete, starsIn, mode, ...) work on the
 * current child, so scenes do not need to know there can be several.
 */

import { tailorSave, type TailorSave } from './lantern/tailor';
import { readCake, type Cake } from './lantern/bakery';
import type { KeyValueStore } from './sound';
import { isFindId } from './finds';
import { isFriendId, type FriendId } from './lantern/friends';
import { isTreasureId } from './lantern/worldTreasures';
import { ERRAND_IDS, findErrand, isErrandId, type ErrandProgress } from './lantern/errands';
import { findStory, isStoryId, STORY_IDS, type StoryProgress } from './lantern/stories';
import { FIRST_FRIEND_ID, GUIDE_ID } from './lantern/cast';
import { chooseWalker, isWalkerSkin, resolvedWalker } from './lantern/walker';
import type { CastSkin } from '../lantern/rig';
import { adapt, BANDS, bandLevel, KEEP_ROUNDS, KINDS, kindSkills, ROUND_RESULTS, type Band, type RoundResult } from './skills';
import { allActivities, WORLDS, type ActivityKind } from './worlds';
import { BREATH_COUNTS, TEMPOS, type BreathCount, type Tempo } from './tune';
import { DEFAULT_SET, VOICE_SET_RE } from './voicePack';
import type { Piece } from './activities/maker/board';
import { validRoom } from './activities/maker/room';
import { validFabric } from './lantern/loom';
import { readKnit } from './lantern/millinery';
import { copyHouse, validHouse, type House } from './lantern/dollhouse';
import { ROW_FIX_KINDS } from './activities/calm/levels';
import { isCastSkin, seasonalDefault, type WornLayers } from './lantern/outfits';
import { onPage, PAGE_CAP, PLAY_PAGES, parsePlacements, pageSpot, pageTilt, findPlaySticker, SAVED_CAP, type Placement } from './stickerPlay';
import { EQUIP_SLOTS, isShopItemId, ownedColor, shopItem, type EquipSlot } from './economy/catalog';
import { BONUS_STAR_CAP, EARN, HEART_CAP, JARS, POCKET_CAP, type EarnReason, type Jars } from './economy/earn';

export const PROGRESS_KEY = 'kla.progress';
export const PROGRESS_VERSION = 2;

export type Mode = 'easy' | 'hard' | 'play';
export const MODES: readonly Mode[] = ['easy', 'hard', 'play'];

/** Easy and Hard pick a level table. Play uses the Easy table (gentlest toys) and its own rules. */
export type Ladder = 'easy' | 'hard';
export function ladder(mode: Mode): Ladder {
  return mode === 'hard' ? 'hard' : 'easy';
}

/** A table keyed by Easy / Hard, read for Play as Easy. */
export function contentOf<T extends Record<Ladder, unknown>>(table: T, mode: Mode): T[Ladder] {
  return table[ladder(mode)];
}
export type Style = 'print' | 'cursive';
export const STYLES: readonly Style[] = ['print', 'cursive'];
export type Hand = 'right' | 'left';
export const HANDS: readonly Hand[] = ['right', 'left'];
export type { Band, RoundResult };

/** Eight original animal badges (docs/art/badge-*.svg): a child picks theirs with one tap, no reading. */
export const BADGES = ['fox', 'owl', 'bear', 'bunny', 'hedgehog', 'turtle', 'cat', 'duck'] as const;
export type Badge = (typeof BADGES)[number];
/** Each badge animal's name: what a child with no name set is called (the grown-up page, WR-19). */
export const BADGE_NAME: Record<Badge, string> = {
  fox: 'Fox',
  owl: 'Owl',
  bear: 'Bear',
  bunny: 'Bunny',
  hedgehog: 'Hedgehog',
  turtle: 'Turtle',
  cat: 'Cat',
  duck: 'Duck',
};
export const MAX_CHILDREN = 4;
export const MAX_NAME = 20;

/** One activity's skill record for one child. */
export interface SkillRecord {
  /** The current level, 0-based. */
  level: number;
  /** The highest level reached. */
  best: number;
  /** The last rounds (at most KEEP_ROUNDS), oldest first. */
  rounds: RoundResult[];
  /** How many of the last rounds were played at the current level (the rule only counts those). */
  since: number;
  /** Day last played, "YYYY-MM-DD" on the device clock (day only, no time). */
  day: string;
  /**
   * Only on the four calm games that read their level one row too low until 2026-12-26
   * (ROW_FIX_KINDS): the level here names its own row of the level table. A record without the mark
   * was saved before the fix and is moved down one level when it is read, once.
   */
  ownRow?: true;
}

/** Hearts and stars to spend, and what the Cozy Shop sold this child (PANT-2640 plan section 2). */
export interface Wallet {
  /** Hearts to spend now. 0..HEART_CAP. */
  hearts: number;
  /** Stars earned outside activities (deliveries), lifetime. 0..BONUS_STAR_CAP. */
  bonusStars: number;
  /** Stars spent in the shop, lifetime. Never more than done.length + bonusStars. */
  starsSpent: number;
  /** Shop item ids owned, in the order bought (treats are not owned: they wait in `pocket`). */
  owned: string[];
  /** Picked per slot, from owned items only. */
  equip?: Partial<Record<EquipSlot, string>>;
  /** Treats waiting to be given to a friend, by item id. 1..POCKET_CAP each. */
  pocket?: Record<string, number>;
  /** Friends who have had a cocoa delivery (the first time pays a star). */
  delivered?: FriendId[];
}

/** A cocoa delivery under way (PANT-2641 draws it; saved so it carries on after a reload). */
export interface Delivery {
  /** Who rides the sled holding the mug. */
  rider: FriendId | 'lantern';
  /** The shivering friend the cocoa goes to. */
  to: FriendId;
}

export type BuyResult = 'bought' | 'owned' | 'short' | 'unknown';

/** What a purchase in this shop visit took, so it can be given back before the shop closes. */
interface Sale {
  id: string;
  hearts: number;
  stars: number;
}

export interface Child {
  bakeryUnlocked?: true;
  bakeryCake?: Cake;
  clinicPatch?: Patch;
  picnicCloth?: Motif;
  /** The Riverbank Clay Hut (PANT-2835): guided goals finished and the fired pieces on the shelf. */
  clay?: ClaySave;
  /** The Shape Shop's Float Cart (PANT-2842): guided goals finished and the served treats on the counter. */
  cart?: CartSave;
  /** The Garden Kitchen (PANT-2838): guided lessons finished and the served dishes on the lunch table. */
  kitchen?: KitchenSave;
  /** The Village Post Office mailroom (PANT-2848): guided lessons finished and the cards in the cubbies. */
  mailroom?: MailroomSave;
  /** The Pine Woods wooden toymaker bench (PANT-2839): guided lessons finished and the rolled toys on the shelf. */
  toymaker?: ToymakerSave;
  /** The Bouquet Bar (PANT-2843): guided lessons finished and the crowns and bouquets given to friends. */
  bouquet?: BouquetSave;
  /** The Meadow Overlook train table (PANT-2831): guided goals finished and the free table. */
  train?: TrainSave;
  /** The Forest Band Jam Studio's next lesson and free-play song (PANT-2833). */
  jam?: JamSave;
  /** The Garden Greenhouse's next lesson and free-play pots (PANT-2834). */
  greenhouse?: GreenhouseSave;
  /** The Lantern Craft workshop's next lesson, free-play lantern and hung lanterns (PANT-2836). */
  lanternCraft?: CraftSave;
  /** The Charm Jeweler's next lesson, free-play cord and wrapped gifts (PANT-2840). */
  jeweler?: JewelerSave;
  /** The Puppet Theater's next lesson, free-play stage and recorded show (PANT-2841). */
  theater?: TheaterSave;
  /** The Patchwork Quilt studio's next lesson, free-play quilt and drape (PANT-2837). */
  quilt?: QuiltSave;
  /** The Sandcastle Beach Architect's next lesson, free-play beach and moat (PANT-2845). */
  sandcastle?: SandSave;
  /** The Stargazer studio's next lesson and free-play sky (PANT-2849). */
  stargazer?: StargazerSave;
  /** The Nature Rubbing Field Journal's next lesson, journal pages and open page (PANT-2850). */
  journal?: JournalSave;
  /** The Origami Folding Bench's finished lessons and the fleet on the brook (PANT-2847). */
  origami?: OrigamiSave;
  /** The Kite & Wind-Spinner Workshop's next lesson, free-play kite and bell round (PANT-2846). */
  kites?: KiteSave;
  /** The Sky Deck Weather Conductor's next lesson and free-play sky (PANT-2844). */
  weather?: WeatherSave;
  /** The Plushie Salon's next guided request and free-play look (PANT-2832). */
  salon?: SalonSave;
  /** "c1" to "c9": never shown, only joins the record to the current pointer. */
  id: string;
  badge: Badge;
  /** Optional first name typed by a grown-up; only spoken and traced, never sent anywhere. */
  name?: string;
  band: Band;
  style: Style;
  /** The grown-up's Easy / Hard / Play default. Hard starts new activities at their top level. Play does not. */
  mode: Mode;
  hand: Hand;
  /** Fewer animations. */
  calm: boolean;
  /**
   * Show the words when the guide talks (captions), for a child who can't hear
   * the voice. Off unless a grown-up turns it on. The switch is ui-redo slice 4;
   * the caption bubbles that read it are slice 5.
   */
  captions?: boolean;
  /**
   * Show the words on the home map's signs (what each place and game teaches).
   * Off unless a grown-up turns it on: most children here can't read yet, and
   * the founder found the words clutter (triage t-008). Old saves have no field
   * and read as off.
   */
  signWords?: boolean;
  /**
   * The voice set this child hears (a grown-up's pick in the Voice setting): a confirmed set's name
   * (content/voice/<name>.json). Missing means the usual voice. A name the game no longer has, or one
   * not confirmed, is heard as the usual voice (src/core/voicePack.ts layersFor).
   */
  voice?: string;
  /** Rhythm drums' speed (Music Pond): slow beats get a wider timing window. */
  tempo: Tempo;
  /** How many breaths Breathing buddy counts (3, 5 or 10). */
  breaths: BreathCount;
  /** Finished activities as "<worldId>/<activityId>", in the order they were finished. */
  done: string[];
  /** Skill records by "<worldId>/<activityId>". */
  skills: Record<string, SkillRecord>;
  /** Kinds of things collected for the "My finds" shelf (ids from SHELF in finds.ts), in the order found. */
  finds: string[];
  /** Treasures picked up while walking the home world (W12; ids from WORLD_TREASURES), in the order found. */
  treasures: string[];
  /** Friends this child has met in the world (W2c; ids from FRIEND_IDS), in the order met. */
  metFriends: FriendId[];
  /** Stories this child has started (PANT-2382; ids from STORIES): the beat reached and whether the keepsake was earned. */
  stories?: Record<string, StoryProgress>;
  /** Errands this child has started (PANT-2651; ids from ERRANDS): the step reached and whether it was ever finished. */
  errands?: Record<string, ErrandProgress>;
  /** The friend currently walking alongside the guide as a travel buddy (W2c), if any. */
  buddy?: FriendId;
  tailor?: TailorSave;
  /** My room (BD-07): the pieces of the one room this child furnished; Nubbin's room in the hub shows it. */
  room?: Piece[];
  globe?: Globe;
  cobbler?: Design;
  /** The dollhouse this child decorated in free play (PANT-2823); the dollhouse in the Dress-up House shows it. */
  dollhouse?: House;
  /**
   * Where the guide last stood on the home map (a trail junction's id; the lantern look), so the
   * child starts where they left off. The scene checks it against its own map; unknown means the plaza.
   */
  homeAt?: string;
  /** Who walks on the home map (W2d). Missing means the guide. A skin id, never a name. */
  walker?: CastSkin;
  /** Outfit layers worn by each cast skin (PANT-2145). Missing means the seasonal default (winter). */
  outfits?: Record<string, WornLayers>;
  runway?: Wardrobe;
  /** Activity kinds whose first-time animated tutorial this child has already seen. */
  seenTutorials?: string[];
  /**
   * Game kinds whose spoken opening this child has heard to the end (src/core/listen.ts): the first
   * time a game is opened its explanation cannot be cut short; after that a tap may skip it.
   * Every child has the list, empty or not. A save from before the list existed has none: it is
   * then made, once, from the games that child already has a star or a level record in
   * (`heardFromRecords`), so a child who already plays is not held through every opening again.
   */
  heardGames?: string[];
  /** Hearts, spendable stars and shop things (PANT-2640). Missing means none yet. */
  wallet?: Wallet;
  /** A cocoa delivery under way, if any (PANT-2640). */
  delivery?: Delivery;
  /** Stickers placed on the sticker book's play pages (sticker-playscape), bottom first. Missing means none. */
  playPages?: Placement[];
}

/** A junction id as saved in `homeAt`: a short plain word, checked again by the map that reads it. */
const HOME_AT_RE = /^[A-Za-z][A-Za-z0-9-]{0,31}$/;

export interface ProgressData {
  v: typeof PROGRESS_VERSION;
  children: Child[];
  /** The id of the child playing now. */
  current: string;
}

export type ChildSettings = Partial<Pick<Child, 'badge' | 'name' | 'band' | 'style' | 'mode' | 'hand' | 'calm' | 'captions' | 'signWords' | 'voice' | 'tempo' | 'breaths'>>;

export function newChild(id: string, badge: Badge, settings: ChildSettings = {}): Child {
  const child: Child = { id, badge, band: 'a', style: 'print', mode: 'easy', hand: 'right', calm: false, tempo: 'normal', breaths: 5, done: [], skills: {}, finds: [], treasures: [], metFriends: [], heardGames: [] };
  return applySettings(child, settings);
}

export function freshProgress(): ProgressData {
  return { v: PROGRESS_VERSION, children: [newChild('c1', BADGES[0])], current: 'c1' };
}

export function activityKey(worldId: string, activityId: string): string {
  return `${worldId}/${activityId}`;
}

const KEY_RE = /^[a-z0-9-]+\/[a-z0-9-]+$/;
const TUTORIAL_KIND_RE = /^[a-z0-9-]+$/;
const ID_RE = /^c[1-9]$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Letters (any language), spaces, hyphens and apostrophes. */
const NAME_RE = /^[\p{L}][\p{L} '-]*$/u;

/** A name as a grown-up typed it, tidied; undefined when empty or not a name. */
export function cleanName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();
  return name && NAME_RE.test(name) ? name : undefined;
}

function applySettings(child: Child, s: ChildSettings): Child {
  if (s.badge !== undefined && BADGES.includes(s.badge)) child.badge = s.badge;
  if ('name' in s) {
    const name = cleanName(s.name);
    if (name) child.name = name;
    else delete child.name;
  }
  if (s.band !== undefined && BANDS.includes(s.band)) child.band = s.band;
  if (s.style !== undefined && STYLES.includes(s.style)) child.style = s.style;
  if (s.mode !== undefined && MODES.includes(s.mode)) child.mode = s.mode;
  if (s.hand !== undefined && HANDS.includes(s.hand)) child.hand = s.hand;
  if (s.calm !== undefined) child.calm = s.calm === true;
  if (s.captions !== undefined) {
    if (s.captions === true) child.captions = true;
    else delete child.captions;
  }
  if (s.signWords !== undefined) {
    if (s.signWords === true) child.signWords = true;
    else delete child.signWords;
  }
  if ('voice' in s) {
    if (typeof s.voice === 'string' && VOICE_SET_RE.test(s.voice) && s.voice !== DEFAULT_SET) child.voice = s.voice;
    else delete child.voice;
  }
  if (s.tempo !== undefined && TEMPOS.includes(s.tempo)) child.tempo = s.tempo;
  if (s.breaths !== undefined && (BREATH_COUNTS as readonly number[]).includes(s.breaths)) child.breaths = s.breaths;
  return child;
}

const keys = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === 'string' && KEY_RE.test(k)))] : []);
const findIds = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === 'string' && isFindId(k)))] : []);
const treasureIds = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === 'string' && isTreasureId(k)))] : []);
const friendIds = (v: unknown): FriendId[] => (Array.isArray(v) ? [...new Set(v.filter((k): k is FriendId => typeof k === 'string' && isFriendId(k)))] : []);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const int = (v: unknown, max: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null);

/** Saved story progress, keeping only known stories and beats each story still has. */
function parseStories(v: unknown): Record<string, StoryProgress> | undefined {
  const o = obj(v);
  if (!o) return undefined;
  const out: Record<string, StoryProgress> = {};
  for (const [id, raw] of Object.entries(o)) {
    const story = isStoryId(id) ? findStory(id) : undefined;
    const rec = obj(raw);
    if (!story || !rec) continue;
    const keepsake = rec.keepsake === true;
    const beat = int(rec.beat, story.beats.length) ?? 0;
    const step = int(rec.step, (story.beats[beat]?.taps ?? 1) - 1) ?? 0;
    const sp: StoryProgress = { beat, keepsake, step, plays: int(rec.plays, 999999) ?? 0 };
    if (typeof rec.day === 'string' && DAY_RE.test(rec.day)) sp.day = rec.day;
    if (id === 'soup' && beat === 1) {
      const mask = int(rec.picked, 7) ?? 0;
      sp.picked = mask.toString(2).replaceAll('0', '').length === step ? mask : (1 << step) - 1;
    }
    if (beat > 0 || keepsake) out[id] = sp;
  }
  return Object.keys(out).length ? out : undefined;
}

/** A whole number clamped into 0..max; anything else is 0. */
const count = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);

/** A saved wallet, keeping only known items and numbers that make sense. `earned` is the lifetime activity stars. */
export function parseWallet(v: unknown, earned: number): Wallet | undefined {
  const o = obj(v);
  if (!o) return undefined;
  const bonusStars = count(o.bonusStars, BONUS_STAR_CAP);
  const owned = Array.isArray(o.owned) ? [...new Set(o.owned.filter((id): id is string => isShopItemId(id) && shopItem(id)!.slot !== 'treat'))] : [];
  const wallet: Wallet = { hearts: count(o.hearts, HEART_CAP), bonusStars, starsSpent: Math.min(count(o.starsSpent, BONUS_STAR_CAP * 2), earned + bonusStars), owned };
  const eq = obj(o.equip);
  if (eq) {
    const equip: Partial<Record<EquipSlot, string>> = {};
    for (const slot of EQUIP_SLOTS) {
      const id = eq[slot];
      if (typeof id === 'string' && owned.includes(id) && shopItem(id)?.slot === slot) equip[slot] = id;
    }
    if (Object.keys(equip).length) wallet.equip = equip;
  }
  const po = obj(o.pocket);
  if (po) {
    const pocket: Record<string, number> = {};
    for (const [id, n] of Object.entries(po)) {
      const c = count(n, POCKET_CAP);
      if (c > 0 && shopItem(id)?.slot === 'treat') pocket[id] = c;
    }
    if (Object.keys(pocket).length) wallet.pocket = pocket;
  }
  const delivered = friendIds(o.delivered);
  if (delivered.length) wallet.delivered = delivered;
  return wallet;
}

/** A saved delivery, or undefined when it no longer makes sense (never an error). */
export function parseDelivery(v: unknown): Delivery | undefined {
  const o = obj(v);
  if (!o || typeof o.to !== 'string' || !isFriendId(o.to)) return undefined;
  const rider = o.rider;
  if (typeof rider !== 'string' || (rider !== 'lantern' && !isFriendId(rider)) || rider === o.to) return undefined;
  return { rider, to: o.to };
}

function cloneWallet(w: Wallet): Wallet {
  const copy: Wallet = { ...w, owned: [...w.owned] };
  if (w.equip) copy.equip = { ...w.equip };
  if (w.pocket) copy.pocket = { ...w.pocket };
  if (w.delivered) copy.delivered = [...w.delivered];
  return copy;
}

/** Saved errand progress, keeping only known errands and steps each errand still has. */
function parseErrands(v: unknown): Record<string, ErrandProgress> | undefined {
  const o = obj(v);
  if (!o) return undefined;
  const out: Record<string, ErrandProgress> = {};
  for (const [id, raw] of Object.entries(o)) {
    const errand = isErrandId(id) ? findErrand(id) : undefined;
    const rec = obj(raw);
    if (!errand || !rec) continue;
    const done = rec.done === true;
    const step = int(rec.step, errand.steps.length) ?? 0;
    if (step > 0 || done) out[id] = { step, done };
  }
  return Object.keys(out).length ? out : undefined;
}

function parseSkill(v: unknown): SkillRecord | null {
  const o = obj(v);
  if (!o) return null;
  const level = int(o.level, 20);
  if (level === null) return null;
  const rounds = Array.isArray(o.rounds) ? o.rounds.filter((r): r is RoundResult => ROUND_RESULTS.includes(r as RoundResult)).slice(-KEEP_ROUNDS) : [];
  const best = Math.max(level, int(o.best, 20) ?? 0);
  const since = Math.min(rounds.length, int(o.since, KEEP_ROUNDS) ?? 0);
  const day = typeof o.day === 'string' && DAY_RE.test(o.day) ? o.day : '';
  return { level, best, rounds, since, day, ...(o.ownRow === true ? { ownRow: true as const } : {}) };
}

/**
 * A record of one of the four calm games that read their level one row too low: saved levels 1 and
 * 2 both played row 1, and level 3 played row 2. Moved down one, the number names the row she was
 * playing, so she opens what she had. Her rounds stay (they were played on that row) and so does
 * the best level she reached, which other games of the same skill start from. The mark stops a
 * second move.
 */
function toOwnRow(key: string, rec: SkillRecord): SkillRecord {
  const kind = kindByKey().get(key);
  if (!kind || !ROW_FIX_KINDS.includes(kind)) {
    delete rec.ownRow;
    return rec;
  }
  if (!rec.ownRow) rec.level = Math.max(0, rec.level - 1);
  rec.ownRow = true;
  return rec;
}

function parseChild(v: unknown): Child | null {
  const o = obj(v);
  if (!o || typeof o.id !== 'string' || !ID_RE.test(o.id) || !BADGES.includes(o.badge as Badge)) return null;
  const child = newChild(o.id, o.badge as Badge, {
    name: o.name as string | undefined,
    band: o.band as Band,
    style: o.style as Style,
    mode: o.mode as Mode,
    hand: o.hand as Hand,
    calm: o.calm === true,
    captions: o.captions === true,
    signWords: o.signWords === true,
    ...(typeof o.voice === 'string' ? { voice: o.voice } : {}),
    tempo: o.tempo as Tempo,
    breaths: o.breaths as BreathCount,
  });
  child.done = keys(o.done);
  if (o.bakeryUnlocked === true) child.bakeryUnlocked = true;
  const cake = readCake(o.bakeryCake);
  if (cake) child.bakeryCake = cake;
  for (const motif of motifs) if (o.picnicCloth === motif) child.picnicCloth = motif;
  const clay = parseClay(o.clay);
  if (clay) child.clay = clay;
  const cart = parseCart(o.cart);
  if (cart) child.cart = cart;
  const kitchen = parseKitchen(o.kitchen);
  if (kitchen) child.kitchen = kitchen;
  const mailroom = parseMailroom(o.mailroom);
  if (mailroom) child.mailroom = mailroom;
  const toymaker = parseToymaker(o.toymaker);
  if (toymaker) child.toymaker = toymaker;
  const bouquet = parseBouquet(o.bouquet);
  if (bouquet) child.bouquet = bouquet;
  const train = parseTrain(o.train);
  if (train) child.train = train;
  const jam = readJam(o.jam);
  if (jam) child.jam = jam;
  const greenhouse = readGreenhouse(o.greenhouse);
  if (greenhouse) child.greenhouse = greenhouse;
  const lanternCraft = readCraft(o.lanternCraft);
  if (lanternCraft) child.lanternCraft = lanternCraft;
  const jeweler = readJeweler(o.jeweler);
  if (jeweler) child.jeweler = jeweler;
  const theater = readTheater(o.theater);
  if (theater) child.theater = theater;
  const quilt = readQuiltSave(o.quilt);
  if (quilt) child.quilt = quilt;
  const sandcastle = readSandSave(o.sandcastle);
  if (sandcastle) child.sandcastle = sandcastle;
  const stargazer = readStargazerSave(o.stargazer);
  if (stargazer) child.stargazer = stargazer;
  const journal = readJournalSave(o.journal);
  if (journal) child.journal = journal;
  const origami = parseOrigami(o.origami);
  if (origami) child.origami = origami;
  const kites = readKiteSave(o.kites);
  if (kites) child.kites = kites;
  const weather = readWeatherSave(o.weather);
  if (weather) child.weather = weather;
  const salon = readSalon(o.salon);
  if (salon) child.salon = salon;
  child.finds = findIds(o.finds);
  child.treasures = treasureIds(o.treasures);
  child.metFriends = friendIds(o.metFriends);
  if (o.clinicPatch === 'heart' || o.clinicPatch === 'star') child.clinicPatch = o.clinicPatch;
  const tailor = tailorSave.safeParse(o.tailor);
  if (tailor.success) child.tailor = tailor.data;
  if (!child.tailor?.following && typeof o.buddy === 'string' && isFriendId(o.buddy)) {
    child.buddy = o.buddy;
    if (!child.metFriends.includes(o.buddy)) child.metFriends.push(o.buddy);
  }
  if (typeof o.homeAt === 'string' && HOME_AT_RE.test(o.homeAt)) child.homeAt = o.homeAt;
  if (typeof o.walker === 'string' && isWalkerSkin(o.walker) && o.walker !== GUIDE_ID && resolvedWalker(o.walker, [o.walker]) === o.walker) {
    child.walker = o.walker;
  }
  const wallet = parseWallet(o.wallet, child.done.length);
  if (wallet) child.wallet = wallet;
  const delivery = parseDelivery(o.delivery);
  if (delivery) child.delivery = delivery;
  const outfits = parseOutfits(o.outfits, wallet?.owned ?? []);
  if (outfits) child.outfits = outfits;
  const wardrobe = readWardrobe(o.runway);
  if (wardrobe) child.runway = wardrobe;
  if (Array.isArray(o.seenTutorials)) {
    const seen = [...new Set(o.seenTutorials.filter((k): k is string => typeof k === 'string' && TUTORIAL_KIND_RE.test(k)))];
    if (seen.length) child.seenTutorials = seen;
  }
  // The list is kept even when empty: "no list" means a save from before it existed (see below).
  const heardList = Array.isArray(o.heardGames);
  if (heardList) child.heardGames = [...new Set((o.heardGames as unknown[]).filter((k): k is string => typeof k === 'string' && TUTORIAL_KIND_RE.test(k)))];
  const stories = parseStories(o.stories);
  if (stories) child.stories = stories;
  const errands = parseErrands(o.errands);
  if (errands) child.errands = errands;
  const globe = parseGlobe(o.globe);
  if (globe) child.globe = globe;
  const design = readDesign(o.cobbler);
  if (design) child.cobbler = design;
  const placed = parsePlacements(o.playPages);
  if (placed.length) child.playPages = placed;
  if (Array.isArray(o.room)) {
    const room = validRoom(o.room.filter(isPiece));
    if (room.length) child.room = room;
  }
  const dollhouse = validHouse(o.dollhouse);
  if (dollhouse) child.dollhouse = dollhouse;
  const skills = obj(o.skills) ?? {};
  for (const [k, s] of Object.entries(skills)) {
    const rec = KEY_RE.test(k) ? parseSkill(s) : null;
    if (rec) child.skills[k] = toOwnRow(k, rec);
  }
  if (!heardList) child.heardGames = heardFromRecords(child);
  return child;
}

/**
 * For a save from before "heard" was kept (story gdd-05): the games this child already plays, which
 * are the kinds she has a star or a level record in. She knows those openings, so they may be cut
 * short from the first sitting after the update; a game she has never played is still a first hearing.
 */
function heardFromRecords(child: Child): string[] {
  const kinds = new Set<string>();
  for (const key of [...child.done, ...Object.keys(child.skills)]) {
    const kind = kindByKey().get(key);
    if (kind && TUTORIAL_KIND_RE.test(kind)) kinds.add(kind);
  }
  return [...kinds];
}

/** Turn whatever was stored into valid progress, keeping every part that still makes sense. */
export function parseProgress(raw: string | null): ProgressData {
  return readProgress(raw) ?? freshProgress();
}

/**
 * The saved progress, or null when there is none to keep: nothing stored, not JSON, another
 * version, or no child that still makes sense. `parseProgress` starts fresh in those cases; a
 * grown-up bringing back a copy, and the tablet's backup copy, must tell the two apart
 * (src/core/progressCopy.ts, src/core/backupMirror.ts).
 */
export function readProgress(raw: string | null): ProgressData | null {
  if (!raw) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  return progressFrom(json);
}

/** The same for a value already read from JSON. */
export function progressFrom(json: unknown): ProgressData | null {
  const fresh = freshProgress();
  const o = obj(json);
  if (!o) return null;
  if (o.v === 1) {
    // Version 1 had one child: its stars, finds and mode become the first child.
    const child = fresh.children[0];
    child.mode = MODES.includes(o.mode as Mode) ? (o.mode as Mode) : 'easy';
    child.done = keys(o.done);
    child.finds = findIds(o.finds);
    child.heardGames = heardFromRecords(child);
    return fresh;
  }
  if (o.v !== PROGRESS_VERSION || !Array.isArray(o.children)) return null;
  const children: Child[] = [];
  for (const c of o.children) {
    const child = parseChild(c);
    if (!child || children.length >= MAX_CHILDREN) continue;
    // Ids and badges are unique on a device (the picker tells children apart by badge alone).
    if (children.some((x) => x.id === child.id || x.badge === child.badge)) continue;
    children.push(child);
  }
  if (children.length === 0) return null;
  const current = children.some((c) => c.id === o.current) ? (o.current as string) : children[0].id;
  return { v: PROGRESS_VERSION, children, current };
}

/** Today on the device clock as "YYYY-MM-DD" (local time). */
export function dayOf(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function parseOutfits(v: unknown, owned: readonly string[]): Record<string, WornLayers> | undefined {
  const o = obj(v);
  if (!o) return undefined;
  const out: Record<string, WornLayers> = {};
  for (const [id, raw] of Object.entries(o)) {
    const worn = obj(raw);
    if (!isCastSkin(id) || !worn) continue;
    out[id] = cleanWorn(worn, owned);
  }
  return Object.keys(out).length ? out : undefined;
}

/** Worn layers as booleans, with a hat or scarf color kept only when it is an owned shop item's. */
function cleanWorn(worn: Record<string, unknown>, owned: readonly string[]): WornLayers {
  const out: WornLayers = { hat: worn.hat === true, scarf: worn.scarf === true, mittens: worn.mittens === true };
  const knit = readKnit(worn.knit);
  if (knit) out.knit = knit;
  const t = obj(worn.color);
  if (validFabric(worn.fabric)) out.fabric = worn.fabric;
  const hat = out.fabric ? undefined : ownedColor('hat', t?.hat, owned);
  const scarf = ownedColor('scarf', t?.scarf, owned);
  if (hat || scarf) out.color = { ...(hat ? { hat } : {}), ...(scarf ? { scarf } : {}) };
  return out;
}

function isPiece(v: unknown): v is Piece {
  const o = obj(v);
  const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  return !!o && typeof o.kind === 'string' && num(o.uid) && num(o.x) && num(o.y) && num(o.scale) && num(o.angle);
}

function cloneChild(c: Child): Child {
  const skills: Record<string, SkillRecord> = {};
  for (const [k, s] of Object.entries(c.skills)) skills[k] = { ...s, rounds: [...s.rounds] };
  const copy: Child = { ...c, done: [...c.done], finds: [...c.finds], treasures: [...c.treasures], metFriends: [...c.metFriends], skills };
  if (c.tailor) copy.tailor = { ...c.tailor, pattern: { ...c.tailor.pattern } };
  if (c.bakeryCake) copy.bakeryCake = readCake(c.bakeryCake);
  if (c.globe) copy.globe = parseGlobe(c.globe);
  if (c.cobbler) copy.cobbler = readDesign(c.cobbler);
  if (c.room) copy.room = c.room.map((p) => ({ ...p }));
  if (c.dollhouse) copy.dollhouse = copyHouse(c.dollhouse);
  if (c.clay) copy.clay = parseClay(c.clay);
  if (c.cart) copy.cart = parseCart(c.cart);
  if (c.kitchen) copy.kitchen = parseKitchen(c.kitchen);
  if (c.mailroom) copy.mailroom = parseMailroom(c.mailroom);
  if (c.toymaker) copy.toymaker = parseToymaker(c.toymaker);
  if (c.bouquet) copy.bouquet = parseBouquet(c.bouquet);
  if (c.train) copy.train = parseTrain(c.train);
  if (c.jam) copy.jam = readJam(c.jam);
  if (c.greenhouse) copy.greenhouse = readGreenhouse(c.greenhouse);
  if (c.lanternCraft) copy.lanternCraft = readCraft(c.lanternCraft);
  if (c.jeweler) copy.jeweler = readJeweler(c.jeweler);
  if (c.theater) copy.theater = readTheater(c.theater);
  if (c.quilt) copy.quilt = readQuiltSave(c.quilt);
  if (c.sandcastle) copy.sandcastle = readSandSave(c.sandcastle);
  if (c.stargazer) copy.stargazer = readStargazerSave(c.stargazer);
  if (c.journal) copy.journal = readJournalSave(c.journal);
  if (c.origami) copy.origami = parseOrigami(c.origami);
  if (c.kites) copy.kites = readKiteSave(c.kites);
  if (c.weather) copy.weather = readWeatherSave(c.weather);
  if (c.salon) copy.salon = readSalon(c.salon);
  if (c.stories) {
    copy.stories = {};
    for (const [id, sp] of Object.entries(c.stories)) copy.stories[id] = { ...sp };
  }
  if (c.errands) {
    copy.errands = {};
    for (const [id, ep] of Object.entries(c.errands)) copy.errands[id] = { ...ep };
  }
  if (c.runway) copy.runway = readWardrobe(c.runway);
  if (c.outfits) {
    copy.outfits = {};
    for (const [id, worn] of Object.entries(c.outfits)) copy.outfits[id] = { ...worn, ...(worn.knit && { knit: readKnit(worn.knit) }), ...(worn.color ? { color: { ...worn.color } } : {}) };
  }
  if (c.seenTutorials) copy.seenTutorials = [...c.seenTutorials];
  if (c.heardGames) copy.heardGames = [...c.heardGames];
  if (c.wallet) copy.wallet = cloneWallet(c.wallet);
  if (c.delivery) copy.delivery = { ...c.delivery };
  if (c.playPages) copy.playPages = c.playPages.map((pl) => ({ ...pl }));
  return copy;
}

export type ProgressListener = (p: Progress) => void;

export class Progress {
  private data: ProgressData;
  private listeners = new Set<ProgressListener>();
  /** Purchases in the open shop visit (in memory only: closing the shop makes them final). */
  private visit: Sale[] | null = null;

  constructor(
    private readonly store: KeyValueStore | null,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.data = this.load();
  }

  /** Read from the device (also used after another tab or a reset changed it). */
  load(): ProgressData {
    let raw: string | null;
    try {
      raw = this.store?.getItem(PROGRESS_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.data = parseProgress(raw);
    return this.snapshot();
  }

  /**
   * The saved progress was replaced from outside play (a grown-up brought back a copy, or undid
   * that): read it again and tell the listeners, so the voice, calm setting and stars are the new ones.
   */
  reload(): void {
    this.load();
    this.visit = null;
    this.listeners.forEach((fn) => fn(this));
  }

  snapshot(): ProgressData {
    return { v: PROGRESS_VERSION, children: this.data.children.map(cloneChild), current: this.data.current };
  }

  // Children ------------------------------------------------------------------

  /** The child playing now (a copy; change it through the methods). */
  get child(): Child {
    return cloneChild(this.me);
  }

  get children(): Child[] {
    return this.data.children.map(cloneChild);
  }

  /** The current child's id (seeds the hub's daily finds, so each child gets their own). */
  get childId(): string {
    return this.me.id;
  }

  private get me(): Child {
    return this.data.children.find((c) => c.id === this.data.current) ?? this.data.children[0];
  }

  /** Badges no child has yet (for adding a child). */
  freeBadges(): Badge[] {
    return BADGES.filter((b) => !this.data.children.some((c) => c.badge === b));
  }

  /** Add a child (a grown-up action). Returns its id, or null when there are already four or the badge is taken. */
  addChild(badge: Badge, settings: ChildSettings = {}): string | null {
    if (this.data.children.length >= MAX_CHILDREN || !this.freeBadges().includes(badge)) return null;
    let n = 1;
    while (this.data.children.some((c) => c.id === `c${n}`)) n++;
    const child = newChild(`c${n}`, badge, { ...settings, badge });
    this.data.children.push(child);
    this.changed();
    return child.id;
  }

  /** Change a child's badge, name or settings. A badge another child has is ignored. */
  updateChild(id: string, settings: ChildSettings): void {
    const child = this.data.children.find((c) => c.id === id);
    if (!child) return;
    const s = { ...settings };
    if (s.badge !== undefined && this.data.children.some((c) => c.id !== id && c.badge === s.badge)) delete s.badge;
    const before = JSON.stringify(child);
    applySettings(child, s);
    if (JSON.stringify(child) !== before) this.changed();
  }

  /** Remove a child and everything they earned (the last child cannot be removed). */
  removeChild(id: string): boolean {
    if (this.data.children.length <= 1) return false;
    const i = this.data.children.findIndex((c) => c.id === id);
    if (i < 0) return false;
    this.data.children.splice(i, 1);
    if (this.data.current === id) this.data.current = this.data.children[0].id;
    this.changed();
    return true;
  }

  /** Switch to another child (the badge picker). */
  selectChild(id: string): boolean {
    if (!this.data.children.some((c) => c.id === id)) return false;
    if (this.data.current !== id) {
      this.data.current = id;
      this.visit = null;
      this.changed();
    }
    return true;
  }

  // The current child's settings ----------------------------------------------

  get mode(): Mode {
    return this.me.mode;
  }

  setMode(mode: Mode): void {
    this.updateChild(this.me.id, { mode });
  }

  // Stars, stickers and finds (current child) ---------------------------------

  isDone(worldId: string, activityId: string): boolean {
    return this.me.done.includes(activityKey(worldId, activityId));
  }

  /** Finish an activity: a star and its sticker. Returns true only the first time. */
  complete(worldId: string, activityId: string): boolean {
    const key = activityKey(worldId, activityId);
    if (!KEY_RE.test(key)) throw new Error(`Bad activity key "${key}"`);
    if (this.me.done.includes(key)) return false;
    this.me.done.push(key);
    this.changed();
    return true;
  }

  /**
   * An activity already finished was finished again (the "again" cheer): a heart, since the first
   * finish was its star. Returns the hearts added (0 at the cap or for an unfinished activity).
   */
  replayed(worldId: string, activityId: string): number {
    if (!this.isDone(worldId, activityId)) return 0;
    return this.earn('activity-replay').hearts;
  }

  /** Stars earned in one world. */
  starsIn(worldId: string): number {
    return this.me.done.filter((k) => k.startsWith(`${worldId}/`)).length;
  }

  get totalStars(): number {
    return this.me.done.length;
  }

  hasFind(id: string): boolean {
    return this.me.finds.includes(id);
  }

  /** Put a kind of find on the shelf. Returns true only the first time; unknown ids are ignored. */
  addFind(id: string): boolean {
    if (!isFindId(id) || this.me.finds.includes(id)) return false;
    this.me.finds.push(id);
    this.changed();
    return true;
  }

  setCobbler(design: Design): void {
    this.me.cobbler = readDesign(design);
    this.changed();
  }

  /** The current child's room (BD-07), or none yet. One room per child: saving again replaces it. */
  get room(): Piece[] {
    return (this.me.room ?? []).map((p) => ({ ...p }));
  }

  setRoom(pieces: readonly Piece[]): void {
    const room = validRoom(pieces).map((p) => ({ ...p }));
    if (room.length) this.me.room = room;
    else delete this.me.room;
    this.changed();
  }

  get globe(): Globe {
    return parseGlobe(this.me.globe) ?? freshGlobe();
  }

  setGlobe(globe: Globe): void {
    const valid = parseGlobe(globe);
    if (!valid) return;
    this.me.globe = valid;
    this.changed();
  }

  /** The current child's decorated dollhouse (PANT-2823), or none yet. */
  get dollhouse(): House | undefined {
    return this.me.dollhouse && copyHouse(this.me.dollhouse);
  }

  /** Keep the dollhouse; an empty one forgets it. */
  setDollhouse(house: House): void {
    const kept = validHouse(house);
    if (kept) this.me.dollhouse = kept;
    else delete this.me.dollhouse;
    this.changed();
  }

  /** Where the current child's guide last stood on the home map, if anywhere yet. */
  get homeAt(): string | undefined {
    return this.me.homeAt;
  }

  /**
   * Remember where the guide stands on the home map. Saved quietly: nothing a listener shows
   * (stars, stickers, settings) has changed. Ids that are not a plain word are ignored.
   */
  /** Layers this child has on `skin`. No saved choice means the seasonal default (winter, all three on). */
  outfitOf(skin: string): WornLayers {
    const saved = isCastSkin(skin) ? this.me.outfits?.[skin] : undefined;
    return saved ? { ...saved, ...(saved.knit && { knit: readKnit(saved.knit) }) } : seasonalDefault();
  }

  /** Remember which outfit layers this child put on `skin`. Unknown skins are ignored. */
  setOutfit(skin: string, worn: WornLayers): void {
    if (!isCastSkin(skin)) return;
    const next = cleanWorn(worn as unknown as Record<string, unknown>, this.me.wallet?.owned ?? []);
    const prev = this.me.outfits?.[skin];
    if (prev && JSON.stringify(prev) === JSON.stringify(next)) return;
    this.me.outfits = { ...this.me.outfits, [skin]: next };
    this.save();
  }

  setRunway(book: Wardrobe): void {
    this.me.runway = readWardrobe(book);
    this.save();
  }

  setHomeAt(id: string): void {
    if (!HOME_AT_RE.test(id) || this.me.homeAt === id) return;
    this.me.homeAt = id;
    this.save();
  }

  /** Who walks for the current child. Missing or not allowed means the guide. */
  get walker(): CastSkin {
    return resolvedWalker(this.me.walker, this.me.walker ? [this.me.walker, FIRST_FRIEND_ID] : [FIRST_FRIEND_ID]);
  }

  /**
   * Remember who walks, on this device, for this child. The guide is always
   * allowed. A friend must be in `met`. Returns false when the id is not allowed.
   */
  setWalker(id: string, met: readonly string[] = [FIRST_FRIEND_ID]): boolean {
    if (chooseWalker(this.me.walker, id, met) !== id || !isWalkerSkin(id)) return false;
    if (this.walker === id) return true;
    if (id === GUIDE_ID) delete this.me.walker;
    else this.me.walker = id;
    this.save();
    this.listeners.forEach((fn) => fn(this));
    return true;
  }

  /** How many kinds of things are on the shelf. */
  get findCount(): number {
    return this.me.finds.length;
  }

  hasTreasure(id: string): boolean {
    return this.me.treasures.includes(id);
  }

  /** Keep a treasure picked up on the home world (W12). Returns true only the first time; unknown ids are ignored. */
  addTreasure(id: string): boolean {
    if (!isTreasureId(id) || this.me.treasures.includes(id)) return false;
    this.me.treasures.push(id);
    this.changed();
    return true;
  }

  /** How many treasures this child has picked up across the world. */
  get treasureCount(): number {
    return this.me.treasures.length;
  }

  // Stories (PANT-2382, current child) ---------------------------------------

  /** How far this child got in a story; undefined when never started. */
  storyProgress(id: string): StoryProgress | undefined {
    const sp = this.me.stories?.[id];
    return sp ? { ...sp } : undefined;
  }

  /** A counted action saves immediately and pays nothing until the beat finishes. */
  stepStory(id: string, picked?: number): void {
    const sp = this.me.stories?.[id];
    const beat = sp && findStory(id)?.beats[sp.beat];
    if (!sp || !beat || (sp.step ?? 0) + 1 >= (beat.taps ?? 1)) return;
    sp.step = (sp.step ?? 0) + 1;
    if (picked !== undefined) sp.picked = (sp.picked ?? 0) | (1 << picked);
    this.changed();
  }

  /**
   * One beat of a story done: saves the beat reached. On the last beat the
   * keepsake is earned. Returns true only when this beat earned the keepsake
   * for the first time (replays just play). Unknown stories, and a story
   * already finished in this play, are ignored.
   */
  advanceStory(id: string): boolean {
    const story = findStory(id);
    if (!story) return false;
    const sp = this.me.stories?.[id] ?? { beat: 0, keepsake: false };
    if (sp.beat >= story.beats.length) return false;
    sp.beat += 1;
    sp.step = 0;
    delete sp.picked;
    sp.plays ??= 0;
    if (sp.beat === story.beats.length) {
      sp.plays++;
      sp.day = dayOf(this.now());
    }
    const earned = sp.beat === story.beats.length && !sp.keepsake;
    if (earned) sp.keepsake = true;
    this.me.stories = { ...this.me.stories, [id]: sp };
    this.addTokens('story-beat');
    if (earned) this.addTokens('story-keepsake');
    this.changed();
    return earned;
  }

  /** Play a finished story again from its first beat; the keepsake is kept. */
  replayStory(id: string): void {
    const sp = this.me.stories?.[id];
    if (!sp || sp.beat !== findStory(id)?.beats.length) return;
    sp.beat = 0;
    this.changed();
  }

  /** Ids of the stories whose keepsake this child has earned, in story order (the sticker book's "Stories" page). */
  get storyKeepsakes(): string[] {
    return STORY_IDS.filter((id) => this.me.stories?.[id]?.keepsake);
  }

  // Errands (PANT-2651, current child) ---------------------------------------

  /** How far this child got in an errand; undefined when never started. */
  errandProgress(id: string): ErrandProgress | undefined {
    const ep = this.me.errands?.[id];
    return ep ? { ...ep } : undefined;
  }

  /** Every errand this child has started, for the `errands` test hook. */
  get errands(): Record<string, ErrandProgress> {
    const out: Record<string, ErrandProgress> = {};
    for (const [id, ep] of Object.entries(this.me.errands ?? {})) out[id] = { ...ep };
    return out;
  }

  /**
   * One step of an errand done: saves the step reached. On the last step the
   * errand is finished. Returns true only when this step finished it for the
   * first time, earning the keepsake (replays just play). Unknown errands, and
   * an errand already finished in this play, are ignored.
   */
  advanceErrand(id: string): boolean {
    const errand = findErrand(id);
    if (!errand) return false;
    const ep = this.me.errands?.[id] ?? { step: 0, done: false };
    if (ep.step >= errand.steps.length) return false;
    ep.step += 1;
    const earned = ep.step === errand.steps.length && !ep.done;
    if (earned) ep.done = true;
    this.me.errands = { ...this.me.errands, [id]: ep };
    this.changed();
    return earned;
  }

  /** Play a finished errand again from its first step; the keepsake is kept. */
  replayErrand(id: string): void {
    const ep = this.me.errands?.[id];
    if (!ep || ep.step === 0) return;
    ep.step = 0;
    this.changed();
  }

  /** Ids of the errands this child has finished, in errand order (their keepsakes go on the "Stories" page). */
  get errandKeepsakes(): string[] {
    return ERRAND_IDS.filter((id) => this.me.errands?.[id]?.done);
  }

  // Friends and travel buddies (W2c, current child) ---------------------------

  /** Friends this child has met in the world, in the order met. */
  get metFriends(): FriendId[] {
    return [...this.me.metFriends];
  }

  hasMetFriend(id: string): boolean {
    return (this.me.metFriends as readonly string[]).includes(id);
  }

  /** Remember meeting a friend on this device. Returns true only the first time; unknown ids are ignored. */
  meetFriend(id: string): boolean {
    if (!isFriendId(id) || this.me.metFriends.includes(id)) return false;
    this.me.metFriends.push(id);
    this.addTokens('meet-friend');
    this.changed();
    return true;
  }

  wearPlush(save: TailorSave): void {
    this.me.tailor = tailorSave.parse(save);
    delete this.me.buddy;
    this.changed();
  }

  saveBakery(cake: Cake, unlocked: boolean): void {
    this.me.bakeryCake = readCake(cake);
    if (unlocked) this.me.bakeryUnlocked = true;
    this.changed();
  }

  /** The current child's clay hut, if they have played in it. */
  get clay(): ClaySave | undefined {
    return parseClay(this.me.clay);
  }

  setClay(save: ClaySave): void {
    const valid = parseClay(save);
    if (valid) this.me.clay = valid;
    else delete this.me.clay;
    this.changed();
  }

  /** The current child's float cart, if they have played at it. */
  get cart(): CartSave | undefined {
    return parseCart(this.me.cart);
  }

  setCart(save: CartSave): void {
    const valid = parseCart(save);
    if (valid) this.me.cart = valid;
    else delete this.me.cart;
    this.changed();
  }

  /** The current child's garden kitchen, if they have cooked in it. */
  get kitchen(): KitchenSave | undefined {
    return parseKitchen(this.me.kitchen);
  }

  setKitchen(save: KitchenSave): void {
    const valid = parseKitchen(save);
    if (valid) this.me.kitchen = valid;
    else delete this.me.kitchen;
    this.changed();
  }

  /** The current child's post office mailroom, if they have sent mail in it. */
  get mailroom(): MailroomSave | undefined {
    return parseMailroom(this.me.mailroom);
  }

  setMailroom(save: MailroomSave): void {
    const valid = parseMailroom(save);
    if (valid) this.me.mailroom = valid;
    else delete this.me.mailroom;
    this.changed();
  }

  /** The current child's toymaker bench, if they have played at it. */
  get toymaker(): ToymakerSave | undefined {
    return parseToymaker(this.me.toymaker);
  }

  setToymaker(save: ToymakerSave): void {
    const valid = parseToymaker(save);
    if (valid) this.me.toymaker = valid;
    else delete this.me.toymaker;
    this.changed();
  }

  /** The current child's Bouquet Bar, if they have made flowers in it. */
  get bouquet(): BouquetSave | undefined {
    return parseBouquet(this.me.bouquet);
  }

  setBouquet(save: BouquetSave): void {
    const valid = parseBouquet(save);
    if (valid) this.me.bouquet = valid;
    else delete this.me.bouquet;
    this.changed();
  }

  wearPatch(patch: Patch): void {
    if (this.me.clinicPatch === patch) return;
    this.me.clinicPatch = patch;
    this.changed();
  }

  /** The current child's train table, if they have played at it. */
  get train(): TrainSave | undefined {
    return parseTrain(this.me.train);
  }

  setTrain(save: TrainSave): void {
    const valid = parseTrain(save);
    if (valid) this.me.train = valid;
    else delete this.me.train;
    this.changed();
  }

  setPicnicCloth(motif: Motif): void {
    if (this.me.picnicCloth === motif) return;
    this.me.picnicCloth = motif;
    this.changed();
  }

  /** Keep the band jam's next lesson and free-play song for this child (PANT-2833). */
  setJam(save: JamSave): void {
    const jam = readJam(save);
    if (jam) this.me.jam = jam;
    else delete this.me.jam;
    this.changed();
  }

  /** Keep the greenhouse's next lesson and free-play pots for this child (PANT-2834). */
  setGreenhouse(save: GreenhouseSave): void {
    const greenhouse = readGreenhouse(save);
    if (greenhouse) this.me.greenhouse = greenhouse;
    else delete this.me.greenhouse;
    this.changed();
  }

  /** Keep the Origami Folding Bench's finished lessons and fleet for this child (PANT-2847). */
  setOrigami(save: OrigamiSave): void {
    const origami = parseOrigami(save);
    if (origami) this.me.origami = origami;
    else delete this.me.origami;
    this.changed();
  }

  /** Keep the Sky Deck Weather Conductor's lesson and free-play sky for this child (PANT-2844). */
  setWeather(save: WeatherSave): void {
    const weather = readWeatherSave(save);
    if (weather) this.me.weather = weather;
    else delete this.me.weather;
    this.changed();
  }

  /** Keep the Patchwork Quilt studio's lesson, free-play quilt and drape for this child (PANT-2837). */
  setQuilt(save: QuiltSave): void {
    const quilt = readQuiltSave(save);
    if (quilt) this.me.quilt = quilt;
    else delete this.me.quilt;
    this.changed();
  }

  /** Keep the Sandcastle Beach Architect's lesson, free-play beach and moat for this child (PANT-2845). */
  setSandcastle(save: SandSave): void {
    const sandcastle = readSandSave(save);
    if (sandcastle) this.me.sandcastle = sandcastle;
    else delete this.me.sandcastle;
    this.changed();
  }

  /** Keep the Stargazer studio's lesson and free-play sky for this child (PANT-2849). */
  setStargazer(save: StargazerSave): void {
    const stargazer = readStargazerSave(save);
    if (stargazer) this.me.stargazer = stargazer;
    else delete this.me.stargazer;
    this.changed();
  }

  /** Keep the Nature Rubbing Field Journal's lesson, pages and open page for this child (PANT-2850). */
  setJournal(save: JournalSave): void {
    const journal = readJournalSave(save);
    if (journal) this.me.journal = journal;
    else delete this.me.journal;
    this.changed();
  }

  /** Keep the Kite Workshop's lesson, free-play kite and bell round for this child (PANT-2846). */
  setKites(save: KiteSave): void {
    const kites = readKiteSave(save);
    if (kites) this.me.kites = kites;
    else delete this.me.kites;
    this.changed();
  }

  /** Keep the Lantern Craft workshop's lesson, table and hung lanterns for this child (PANT-2836). */
  setLanternCraft(save: CraftSave): void {
    const craft = readCraft(save);
    if (craft) this.me.lanternCraft = craft;
    else delete this.me.lanternCraft;
    this.changed();
  }

  /** Keep the Charm Jeweler's lesson, cord and wrapped gifts for this child (PANT-2840). */
  setJeweler(save: JewelerSave): void {
    const jeweler = readJeweler(save);
    if (jeweler) this.me.jeweler = jeweler;
    else delete this.me.jeweler;
    this.changed();
  }

  /** Keep the Puppet Theater's lesson, free-play stage and recorded show for this child (PANT-2841). */
  setTheater(save: TheaterSave): void {
    const theater = readTheater(save);
    if (theater) this.me.theater = theater;
    else delete this.me.theater;
    this.changed();
  }

  /** Keep the salon's next request and free-play look for this child (PANT-2832). */
  setSalon(save: SalonSave): void {
    const salon = readSalon(save);
    if (salon) this.me.salon = salon;
    else delete this.me.salon;
    this.changed();
  }

  /** The friend currently walking alongside the guide as a travel buddy, if any. */
  get buddy(): FriendId | undefined {
    return this.me.buddy;
  }

  /**
   * Set (or clear with null) the current child's travel buddy. Setting a valid
   * friend also records them as met. Returns true if the buddy changed.
   */
  setBuddy(id: FriendId | null): boolean {
    if (id !== null && !isFriendId(id)) return false;
    const custom = this.me.tailor?.following;
    if (this.me.tailor) this.me.tailor.following = false;
    if (id === null) {
      if (!this.me.buddy && !custom) return false;
      delete this.me.buddy;
      this.changed();
      return true;
    }
    const metChanged = !this.me.metFriends.includes(id);
    const buddyChanged = this.me.buddy !== id;
    if (!metChanged && !buddyChanged) return false;
    if (metChanged) this.me.metFriends.push(id);
    this.me.buddy = id;
    this.changed();
    return true;
  }

  // Hearts, stars and the Cozy Shop (PANT-2640, current child) ---------------

  /** Hearts to spend now. */
  get hearts(): number {
    return this.me.wallet?.hearts ?? 0;
  }

  /** Stars to spend now: every star earned (activities and deliveries) minus the ones spent. Lifetime stars stay in `totalStars`. */
  get starJar(): number {
    const w = this.me.wallet;
    return Math.max(0, this.me.done.length + (w?.bonusStars ?? 0) - (w?.starsSpent ?? 0));
  }

  /** Earn the tokens `reason` pays (src/core/economy/earn.ts). Returns what was actually added (hearts stop at the cap). */
  earn(reason: EarnReason, n = 1): { hearts: number; stars: number } {
    const got = this.addTokens(reason, n);
    if (got.hearts || got.stars) this.changed();
    return got;
  }

  /** Add tokens without saving (callers save once for the whole change). */
  private addTokens(reason: EarnReason, n = 1): { hearts: number; stars: number } {
    const pay = EARN[reason];
    const times = Math.max(0, Math.floor(n));
    if (!pay || times === 0) return { hearts: 0, stars: 0 };
    const w = this.wallet();
    const hearts = Math.min(HEART_CAP - w.hearts, pay.hearts * times);
    const stars = Math.min(BONUS_STAR_CAP - w.bonusStars, pay.stars * times);
    w.hearts += hearts;
    w.bonusStars += stars;
    return { hearts, stars };
  }

  /** The current child's wallet, made on first use. */
  private wallet(): Wallet {
    return (this.me.wallet ??= { hearts: 0, bonusStars: 0, starsSpent: 0, owned: [] });
  }

  /** Item ids this child owns, in the order bought. */
  get owned(): string[] {
    return [...(this.me.wallet?.owned ?? [])];
  }

  owns(itemId: string): boolean {
    return this.me.wallet?.owned.includes(itemId) ?? false;
  }

  /** What `price` of `pay` would take from each jar now, or null when the child is short. */
  private charge(pay: 'hearts' | 'stars', price: number, jars: Jars): { hearts: number; stars: number } | null {
    if (jars === 'one') {
      if (this.hearts + this.starJar < price) return null;
      const hearts = Math.min(this.hearts, price);
      return { hearts, stars: price - hearts };
    }
    const have = pay === 'hearts' ? this.hearts : this.starJar;
    if (have < price) return null;
    return pay === 'hearts' ? { hearts: price, stars: 0 } : { hearts: 0, stars: price };
  }

  /** Whether the child can buy `itemId` now (the shop shows hollow price icons when not). */
  canBuy(itemId: string, jars: Jars = JARS): boolean {
    const item = shopItem(itemId);
    if (!item || this.ownsAll(itemId)) return false;
    return this.charge(item.pay, item.price, jars) !== null;
  }

  /** True when buying more of `itemId` would do nothing: owned, or a treat with a full pocket. */
  ownsAll(itemId: string): boolean {
    const item = shopItem(itemId);
    if (!item) return false;
    return item.slot === 'treat' ? this.pocketCount(itemId) >= POCKET_CAP : this.owns(itemId);
  }

  /**
   * Buy a shop item: the price leaves the jar and the item goes on straight away (ribbons, toppings
   * and chimes are picked; treats go in the pocket). 'owned' and 'short' change nothing.
   */
  buy(itemId: string, jars: Jars = JARS): BuyResult {
    const item = shopItem(itemId);
    if (!item) return 'unknown';
    if (this.ownsAll(itemId)) return 'owned';
    const cost = this.charge(item.pay, item.price, jars);
    if (!cost) return 'short';
    const w = this.wallet();
    w.hearts -= cost.hearts;
    w.starsSpent += cost.stars;
    if (item.slot === 'treat') w.pocket = { ...w.pocket, [itemId]: this.pocketCount(itemId) + 1 };
    else w.owned.push(itemId);
    if ((EQUIP_SLOTS as readonly string[]).includes(item.slot)) w.equip = { ...w.equip, [item.slot]: itemId };
    this.visit?.push({ id: itemId, ...cost });
    this.changed();
    return 'bought';
  }

  /** The shop opened: purchases from now on can be given back until `closeShop()`. */
  openShop(): void {
    this.visit = [];
  }

  /** The shop closed: this visit's purchases are final. */
  closeShop(): void {
    this.visit = null;
  }

  /** Items bought in this shop visit that can still be given back, oldest first. */
  get boughtThisVisit(): string[] {
    return (this.visit ?? []).map((s) => s.id);
  }

  /** Give back an item bought in this shop visit: the full price goes back in the jar. */
  giveBack(itemId: string): boolean {
    const i = this.visit ? this.visit.map((s) => s.id).lastIndexOf(itemId) : -1;
    const item = shopItem(itemId);
    const w = this.me.wallet;
    if (i < 0 || !item || !w) return false;
    const sale = this.visit!.splice(i, 1)[0]!;
    w.hearts = Math.min(HEART_CAP, w.hearts + sale.hearts);
    w.starsSpent = Math.max(0, w.starsSpent - sale.stars);
    if (item.slot === 'treat') {
      const left = this.pocketCount(itemId) - 1;
      if (left > 0) w.pocket = { ...w.pocket, [itemId]: left };
      else if (w.pocket) {
        delete w.pocket[itemId];
        if (!Object.keys(w.pocket).length) delete w.pocket;
      }
    } else {
      w.owned = w.owned.filter((id) => id !== itemId);
      if (w.equip) {
        for (const slot of EQUIP_SLOTS) if (w.equip[slot] === itemId) delete w.equip[slot];
        if (!Object.keys(w.equip).length) delete w.equip;
      }
      // A color from the item given back comes off every outfit it was on.
      if (item.color && this.me.outfits) {
        for (const [skin, worn] of Object.entries(this.me.outfits)) this.me.outfits[skin] = cleanWorn(worn as unknown as Record<string, unknown>, w.owned);
      }
    }
    this.changed();
    return true;
  }

  /** The item picked for a slot, if any. */
  equipped(slot: EquipSlot): string | undefined {
    return this.me.wallet?.equip?.[slot];
  }

  /** Pick an owned item for a slot, or clear it with null. Returns false for an item not owned or for another slot. */
  equip(slot: EquipSlot, itemId: string | null): boolean {
    if (!EQUIP_SLOTS.includes(slot)) return false;
    const w = this.me.wallet;
    if (itemId === null) {
      if (!w?.equip?.[slot]) return false;
      delete w.equip[slot];
      if (!Object.keys(w.equip).length) delete w.equip;
      this.changed();
      return true;
    }
    if (!w || !this.owns(itemId) || shopItem(itemId)?.slot !== slot) return false;
    if (w.equip?.[slot] === itemId) return true;
    w.equip = { ...w.equip, [slot]: itemId };
    this.changed();
    return true;
  }

  /** How many of a treat wait in the pocket. */
  pocketCount(itemId: string): number {
    return this.me.wallet?.pocket?.[itemId] ?? 0;
  }

  /** Give a pocketed treat to a friend (a munch and a happy line). Returns false when there is none. */
  giveTreat(itemId: string, to: FriendId): boolean {
    const w = this.me.wallet;
    const n = this.pocketCount(itemId);
    if (!w?.pocket || n <= 0 || !isFriendId(to)) return false;
    if (n > 1) w.pocket[itemId] = n - 1;
    else {
      delete w.pocket[itemId];
      if (!Object.keys(w.pocket).length) delete w.pocket;
    }
    this.changed();
    return true;
  }

  // Cocoa deliveries (PANT-2640 section 4; PANT-2641 draws them) -------------

  /** The delivery under way, if any. */
  get delivery(): Delivery | undefined {
    return this.me.delivery ? { ...this.me.delivery } : undefined;
  }

  /** Start a delivery and save it straight away. False when one is already under way or the pair is not valid. */
  startDelivery(d: Delivery): boolean {
    if (this.me.delivery) return false;
    const ok = parseDelivery(d);
    if (!ok) return false;
    this.me.delivery = ok;
    this.changed();
    return true;
  }

  /** The cocoa arrived: pays the delivery (plus a star the first time for this friend), records the friend and clears the delivery. */
  finishDelivery(): { hearts: number; stars: number } {
    const d = this.me.delivery;
    if (!d) return { hearts: 0, stars: 0 };
    const w = this.wallet();
    const got = this.addTokens('delivery');
    if (!w.delivered?.includes(d.to)) {
      got.stars += this.addTokens('delivery-first').stars;
      w.delivered = [...(w.delivered ?? []), d.to];
    }
    delete this.me.delivery;
    this.changed();
    return got;
  }

  /**
   * The child chose another friend for the cocoa under way (they tapped a
   * chilly friend). The rider stays. False when there is no delivery, it
   * already goes to them, or the pair is not valid (the rider cannot get its own cocoa).
   */
  redirectDelivery(to: FriendId): boolean {
    const d = this.me.delivery;
    if (!d || d.to === to) return false;
    const ok = parseDelivery({ rider: d.rider, to });
    if (!ok) return false;
    this.me.delivery = ok;
    this.changed();
    return true;
  }

  /** Drop the delivery under way, with no penalty: the "put the sled back" button on the home map (founder triage t-036). */
  cancelDelivery(): void {
    if (!this.me.delivery) return;
    delete this.me.delivery;
    this.changed();
  }

  /** How many shop things this child has (owned plus pocketed treats), for the grown-up page. */
  get shopCount(): number {
    const w = this.me.wallet;
    return (w?.owned.length ?? 0) + Object.values(w?.pocket ?? {}).reduce((a, b) => a + b, 0);
  }

  // Levels (current child) ----------------------------------------------------

  /**
   * The level an activity plays at now (0-based). A new activity starts at
   * the child's band level, or the highest level reached in another activity
   * with the same skill, whichever is higher; with Hard as the child's default
   * it starts at the top.
   */
  levelOf(worldId: string, activityId: string, kind: ActivityKind): number {
    const levels = KINDS[kind].levels;
    const rec = this.me.skills[activityKey(worldId, activityId)];
    if (rec) return Math.min(rec.level, levels - 1);
    if (this.me.mode === 'hard') return levels - 1;
    return Math.min(levels - 1, Math.max(bandLevel(this.me.band, levels), this.bestInSkill(kind)));
  }

  /** The skill record of an activity, if it was ever played (a copy). */
  skillOf(worldId: string, activityId: string): SkillRecord | undefined {
    const rec = this.me.skills[activityKey(worldId, activityId)];
    return rec && { ...rec, rounds: [...rec.rounds] };
  }

  /** The Easy / Hard buttons: Easy goes to the lowest level, Hard to the highest. */
  setLevel(worldId: string, activityId: string, kind: ActivityKind, level: number): void {
    const levels = KINDS[kind].levels;
    const to = Math.min(levels - 1, Math.max(0, Math.floor(level)));
    const rec = this.record(worldId, activityId, kind);
    if (rec.level === to) return;
    rec.level = to;
    rec.best = Math.max(rec.best, to);
    rec.since = 0;
    this.changed();
  }

  /**
   * Note how a round went, then adapt (plan section 3). Returns 'up' when the
   * next round goes up a level (Nubbin cheers), 'down' when it goes down
   * (nothing is said), or null.
   */
  recordRound(worldId: string, activityId: string, kind: ActivityKind, result: RoundResult): 'up' | 'down' | null {
    if (!ROUND_RESULTS.includes(result)) return null;
    const rec = this.record(worldId, activityId, kind);
    rec.day = dayOf(this.now());
    // Play rounds are not a ladder: they never move the level, and they do not count toward Easy/Hard later.
    if (this.me.mode === 'play') {
      this.changed();
      return null;
    }
    rec.rounds = [...rec.rounds, result].slice(-KEEP_ROUNDS);
    rec.since = Math.min(rec.since + 1, rec.rounds.length);
    const levels = KINDS[kind].levels;
    const step = adapt(rec.rounds.slice(rec.rounds.length - rec.since), rec.level, levels);
    if (step) {
      rec.level += step === 'up' ? 1 : -1;
      rec.best = Math.max(rec.best, rec.level);
      rec.since = 0;
    }
    this.changed();
    return step;
  }

  private record(worldId: string, activityId: string, kind: ActivityKind): SkillRecord {
    const key = activityKey(worldId, activityId);
    if (!KEY_RE.test(key)) throw new Error(`Bad activity key "${key}"`);
    let rec = this.me.skills[key];
    if (!rec) {
      const level = this.levelOf(worldId, activityId, kind);
      rec = this.me.skills[key] = { level, best: level, rounds: [], since: 0, day: dayOf(this.now()) };
      // A record made now names its own row (the calm games that once read one row too low).
      if (ROW_FIX_KINDS.includes(kind)) rec.ownRow = true;
    }
    return rec;
  }

  /** The highest level the child reached in any activity that feeds this kind's skill. */
  private bestInSkill(kind: ActivityKind): number {
    const skill = kindSkills(kind)[0];
    let best = 0;
    for (const [key, rec] of Object.entries(this.me.skills)) {
      const k = this.kindOf(key);
      if (k && kindSkills(k).includes(skill)) best = Math.max(best, rec.best);
    }
    return best;
  }

  private kindOf(key: string): ActivityKind | undefined {
    return kindByKey().get(key);
  }

  // Tutorials (current child) -------------------------------------------------

  /** True once this child has seen the first-open animated tutorial for this game kind. */
  hasSeenTutorial(kind: ActivityKind): boolean {
    return this.me.seenTutorials?.includes(kind) ?? false;
  }

  /** Remember that this child has seen this game kind's first-open tutorial. Returns true only the first time. */
  markTutorialSeen(kind: ActivityKind): boolean {
    if (!TUTORIAL_KIND_RE.test(kind)) return false;
    if (this.me.seenTutorials?.includes(kind)) return false;
    this.me.seenTutorials = [...(this.me.seenTutorials ?? []), kind];
    this.changed();
    return true;
  }

  // The question is heard (current child; src/core/listen.ts) -------------------

  /** True once this child has heard this game kind's spoken opening to the end. */
  hasHeardGame(kind: ActivityKind): boolean {
    return this.me.heardGames?.includes(kind) ?? false;
  }

  /** Remember that this child heard this game kind's opening to the end. Returns true only the first time. */
  markGameHeard(kind: ActivityKind): boolean {
    if (!TUTORIAL_KIND_RE.test(kind)) return false;
    if (this.me.heardGames?.includes(kind)) return false;
    this.me.heardGames = [...(this.me.heardGames ?? []), kind];
    this.changed();
    return true;
  }

  // Play pages (sticker-playscape) -----------------------------------------------

  /** The stickers on a play page that this version draws, bottom first (copies). */
  placements(page: number): Placement[] {
    return onPage(this.me.playPages ?? [], page).map((pl) => ({ ...pl }));
  }

  /** True when a page holds PAGE_CAP stickers already. */
  pageFull(page: number): boolean {
    return onPage(this.me.playPages ?? [], page).length >= PAGE_CAP;
  }

  /**
   * Put a sticker on a page, on top. x and y are 0..1 across and down the page; r is the tilt.
   * Returns its number, or null when the page is full or the sticker or page is not known.
   * Saved quietly: nothing a listener shows (stars, stickers, settings) has changed.
   */
  placeSticker(page: number, id: string, x: number, y: number, r = 0): number | null {
    if (!Number.isInteger(page) || page < 0 || page >= PLAY_PAGES.length || !findPlaySticker(id) || this.pageFull(page)) return null;
    const list = this.me.playPages ?? [];
    if (list.length >= SAVED_CAP) return null;
    const n = list.reduce((m, pl) => Math.max(m, pl.n + 1), 0);
    this.me.playPages = [...list, { n, s: id, p: page, x: pageSpot(x), y: pageSpot(y), r: pageTilt(r) }];
    this.save();
    return n;
  }

  /** Move placed sticker `n` to (x, y), and bring it to the top. False when there is no such sticker. */
  moveSticker(n: number, x: number, y: number): boolean {
    const list = this.me.playPages ?? [];
    const pl = list.find((p) => p.n === n);
    if (!pl) return false;
    this.me.playPages = [...list.filter((p) => p !== pl), { ...pl, x: pageSpot(x), y: pageSpot(y) }];
    this.save();
    return true;
  }

  /** Take placed sticker `n` off its page. False when there is no such sticker. */
  removeSticker(n: number): boolean {
    const list = this.me.playPages ?? [];
    const next = list.filter((p) => p.n !== n);
    if (next.length === list.length) return false;
    if (next.length) this.me.playPages = next;
    else delete this.me.playPages;
    this.save();
    return true;
  }

  // Reset ---------------------------------------------------------------------

  /** Forget the current child's stars, stickers, finds, treasures, stories, errands, met friends, buddy, levels, room, dollhouse, place on the home map, hearts, shop things, delivery and play pages (the grown-up's "reset progress"). Settings stay. */
  reset(): void {
    const me = this.me;
    if (
      me.done.length === 0 &&
      me.finds.length === 0 &&
      me.treasures.length === 0 &&
      !me.bakeryCake && !me.bakeryUnlocked &&
      !me.stories &&
      !me.picnicCloth &&
      !me.clay &&
      !me.cart &&
      !me.kitchen &&
      !me.mailroom &&
      !me.toymaker &&
      !me.bouquet &&
      !me.train &&
      !me.jam &&
      !me.greenhouse &&
      !me.lanternCraft &&
      !me.jeweler &&
      !me.theater &&
      !me.quilt &&
      !me.sandcastle &&
      !me.stargazer &&
      !me.journal &&
      !me.origami &&
      !me.kites &&
      !me.weather &&
      !me.salon &&
      !me.errands &&
      me.metFriends.length === 0 &&
      !me.buddy &&
      !me.tailor &&
      !me.clinicPatch &&
      Object.keys(me.skills).length === 0 &&
      !me.room &&
      !me.globe &&
      !me.cobbler &&
      !me.dollhouse &&
      !me.homeAt &&
      !me.walker &&
      !me.outfits &&
      !me.runway &&
      !me.seenTutorials &&
      !me.heardGames?.length &&
      !me.wallet &&
      !me.delivery &&
      !me.playPages
    ) {
      return;
    }
    me.done = [];
    me.finds = [];
    me.treasures = [];
    delete me.bakeryCake;
    delete me.bakeryUnlocked;
    delete me.stories;
    delete me.picnicCloth;
    delete me.clay;
    delete me.cart;
    delete me.kitchen;
    delete me.mailroom;
    delete me.toymaker;
    delete me.bouquet;
    delete me.train;
    delete me.jam;
    delete me.greenhouse;
    delete me.lanternCraft;
    delete me.jeweler;
    delete me.theater;
    delete me.quilt;
    delete me.sandcastle;
    delete me.stargazer;
    delete me.journal;
    delete me.origami;
    delete me.kites;
    delete me.weather;
    delete me.salon;
    delete me.errands;
    me.metFriends = [];
    delete me.buddy;
    delete me.tailor;
    delete me.clinicPatch;
    me.skills = {};
    delete me.room;
    delete me.globe;
    delete me.cobbler;
    delete me.dollhouse;
    delete me.homeAt;
    delete me.walker;
    delete me.outfits;
    delete me.runway;
    delete me.seenTutorials;
    me.heardGames = [];
    delete me.wallet;
    delete me.delivery;
    delete me.playPages;
    this.visit = null;
    this.changed();
  }

  onChange(fn: ProgressListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private changed(): void {
    this.save();
    this.listeners.forEach((fn) => fn(this));
  }

  private save(): void {
    try {
      this.store?.setItem(PROGRESS_KEY, JSON.stringify(this.data));
    } catch {
      // Storage full or blocked (private mode): keep playing with progress in memory.
    }
  }
}

let kinds: Map<string, ActivityKind> | null = null;

/** Which kind each "<worldId>/<activityId>" is, from the world list. */
function kindByKey(): Map<string, ActivityKind> {
  if (!kinds) {
    kinds = new Map();
    for (const w of WORLDS) for (const a of allActivities(w)) if (a.kind) kinds.set(activityKey(w.id, a.id), a.kind);
    // The hub's seasonal tree (BD-10) is an activity panel too, though not in a world.
    kinds.set(activityKey('hub', 'season-tree'), 'season-tree');
  }
  return kinds;
}
