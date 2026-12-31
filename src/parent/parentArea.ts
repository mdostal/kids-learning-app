/**
 * The parent area: plain DOM and CSS (README stack), behind the grown-up gate.
 * Organized into four focused tabs (Kids, Jump, Lock, Device) so each view stays
 * calm and scannable (PANT-2483), with Parental Area / Game Lock (PANT-2430).
 * Nothing here talks to the network; everything stays on the device.
 */

import { describeAreaLock, worldLabel, zoneLabel, type AreaLock, type AreaLockStore } from '../core/areaLock';
import { freshRecord, type LadderRecord } from '../core/activities/letters/phonemeLadder';
import { pathLine, pathSummary } from '../core/activities/letters/readingPath';
import { ANSWER_DIGITS, GrownUpGate, type Rng } from '../core/gate';
import { LEARNING_PRESETS, type LearningPresetId } from '../core/learningGraph';
import type { ChallengePace } from '../core/learningEngine';
import type { LearningSessionStore, TrailSessionMinutes } from '../core/learningSession';
import { PinStore, PIN_MIN, PIN_MAX, validPin } from '../core/pin';
import { BADGE_NAME, BADGES, HANDS, MAX_CHILDREN, MAX_NAME, MODES, STYLES, type Badge, type Child, type Hand, type Mode, type Progress, type Style } from '../core/progress';
import { childReport, dayWords } from '../core/report';
import { BANDS, isBigKid, type Band } from '../core/skills';
import { BREATH_COUNTS, TEMPOS, type Tempo } from '../core/tune';
import { MAX_PICTURES, type Pictures, type SavedPicture } from '../core/pictures';
import { BUILD } from '../core/update';
import { shopBuys } from '../core/economy/catalog';
import { tokensExplained } from '../core/economy/earn';
import type { PackSetting } from '../core/packs';
import { INSTALLED_WORDS, installHelp, OFFLINE_WORDS, type InstallSource, type OfflineState, type StepIcon } from '../core/installHelp';
import { CREDITS, creditsFor } from './credits';
import { applyCopy, checkCopy, copyFileName, copyText, holdsWords, makeCopy, REFUSAL_WORDS, savedWords, summarize, undoCopy, type CopyStore, type CopySummary, type ProgressCopy, type Replaced } from '../core/progressCopy';
import { COPY_ACCEPT, readCopyFile, type CopySaver } from './copyFile';
import { type AppPlatform, PRIVACY_UPDATED, privacyPolicyFor } from './privacy';
import { SEASON_CHOICES, type SeasonChoice, type SeasonSetting } from '../core/season';
import { nameFor } from '../core/activities/writing/words';
import { gameName } from '../core/gameList';
import { isOpen, PLACES } from '../core/places';
import { studioSearchText, studiosOf } from '../core/lantern/studioList';
import { allActivities, findWorld, WORLDS, zonesOf } from '../core/worlds';
import { DEFAULT_SET, type VoiceChoiceItem } from '../core/voicePack';
import { pillGlide } from '../ui/motion';

export type ParentTab = 'kids' | 'learning' | 'jump' | 'lock' | 'device';

const BASE_TABS: readonly { id: ParentTab; label: string }[] = [
  { id: 'kids', label: 'Kids' },
  { id: 'jump', label: 'Jump' },
  { id: 'lock', label: 'Lock' },
  { id: 'device', label: 'Device' },
];

const ALL_TABS: readonly { id: ParentTab; label: string }[] = [
  { id: 'kids', label: 'Kids' },
  { id: 'learning', label: 'Learning' },
  { id: 'jump', label: 'Jump' },
  { id: 'lock', label: 'Lock' },
  { id: 'device', label: 'Device' },
];

/** WR-19 and WR-20 use the child's first name; with none we can draw, the animal's name stands in. */
const nameNote = (c: Child): string => {
  const n = nameFor(c);
  if (!n.fromBadge) return 'Optional. Stays on this device. My name and greeting cards use it.';
  return c.name
    ? `Optional. Stays on this device. My name can't draw every letter of this name yet, so it uses ${n.name} for now.`
    : `Optional. Stays on this device. Add one for My name and greeting cards; until then they use ${n.name}.`;
};

export interface SoundSetting {
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  /** The grown-ups' lock on the sound (src/core/sound.ts): while set, the child's speaker button changes nothing. */
  readonly locked?: boolean;
  setLocked?(locked: boolean): void;
}

/**
 * "Keep the tablet on Ramble Hollow" (src/core/stayLock.ts StayLock): the switch that asks the tablet
 * to pin the app to the screen. `available` is true only where the tablet can do it (the Android app).
 */
export interface StaySetting {
  readonly available: boolean;
  readonly wanted: boolean;
  readonly pinned: boolean;
  readonly failed: boolean;
  turnOn(): Promise<void>;
  turnOff(): Promise<void>;
}

/** The tablet's own way of holding one app on screen, for where the app cannot ask for it. */
const GUIDED_ACCESS_STEPS = [
  'Once: open the iPad\'s Settings, then Accessibility, then Guided Access. Turn it on and set a passcode under Passcode Settings.',
  'Each time: open Ramble Hollow, then press the top button three times quickly (the Home button on an iPad that has one) and tap Start.',
  'To leave: press the same button three times, type the passcode and tap End.',
] as const;
const PIN_BY_HAND_STEPS = [
  'Once: open the tablet\'s Settings and search for "App pinning" (some tablets say "Pin app"). Turn it on, and turn on asking for the PIN before unpinning.',
  'Each time: open Ramble Hollow, open the list of open apps, tap the picture above the game and choose Pin.',
  'To leave: hold Back and Overview together, or swipe up from the bottom and hold, then type the tablet\'s PIN.',
] as const;

function steps(lines: readonly string[]): HTMLElement {
  return el('ol', { className: 'p-steps' }, ...lines.map((textContent) => el('li', { textContent })));
}

export interface ParentLearningDeps {
  store: LearningSessionStore;
  readLadder?: (childId: string) => LadderRecord | undefined;
  launchTrail: (opts: { presetId: LearningPresetId; locked: boolean }) => void;
}

/** Who keeps the game on the device: the browser for the web version, the app itself in the tablet apps. */
export const KEPT_WORDS = {
  browser: 'Nothing is sent anywhere: the game is saved on this device by the browser.',
  app: 'Nothing is sent anywhere: the game is kept on this device by the app.',
} as const;

export interface ParentAreaDeps {
  progress: Progress;
  sound: SoundSetting;
  /**
   * Where the game runs: 'web' in a browser (the default), 'android' or 'ios' inside the tablet apps.
   * The privacy text, the credits and the "On this tablet" words speak about that device only.
   */
  appPlatform?: AppPlatform;
  /** Clock in ms (performance.now in the browser; a fake in tests). */
  now?: () => number;
  rng?: Rng;
  /** Frame loop for the hold ring; tests leave it out and drive the clock directly. */
  frame?: (cb: () => void) => void;
  /** The optional grown-up PIN store (device-only). Without it the gate always uses the sum. */
  pinStore?: PinStore;
  /**
   * Optional parental area / game lock store (PANT-2430, device-only).
   * Lets a grown-up keep the child inside one world, room, or single game.
   */
  areaLock?: AreaLockStore;
  /** Keep the tablet on the game (t-107): the switch on the Lock tab. Without it the tab shows the steps for the tablet's own lock. */
  stay?: StaySetting;
  /** Where the child is right now, for one-tap "Lock to current place". */
  currentLocation?: () => AreaLock | null;
  /** Called whenever a grown-up locks or unlocks the area so scenes update immediately. */
  onAreaLockChange?: (lock: AreaLock | null) => void;
  /**
   * Grown-up quick jump: one tap to a place, a game or a studio, then the area closes.
   * Without it the Jump list is hidden (tests, and any host that has no navigator).
   * `studio` goes to the studio's place and opens it (the train table, the band jam...:
   * src/core/lantern/studioList.ts); without it the list shows no studios (the flat look has none).
   */
  jump?: {
    place(placeId: string): void;
    activity(worldId: string, activityId: string): void;
    studio?(studioId: string): void;
  };
  /**
   * Optional on-device playtest & feedback report tool (src/core/feedback.ts).
   * Hidden when omitted (existing unit tests).
   */
  feedback?: {
    enabled(): boolean;
    setEnabled(on: boolean): void;
    openTray(): void;
    counts(): Promise<{ total: number; unsent: number }>;
  };
  /**
   * Called when the area closes: `reset` is true if progress was reset while it
   * was open, `changed` if anything about the children changed (who is
   * playing, a setting, a child added or removed, the season), so the game can redraw.
   */
  onClose?: (result: { reset: boolean; changed: boolean }) => void;
  /** Picture for a badge (the same SVG the game draws); without it the buttons show the animal's name. */
  badgeUrl?: (badge: Badge) => string;
  /** The big-kid mark SVG (docs/art/big-kid.svg): shown on a D/E child's badge. */
  bigKidUrl?: () => string;
  onOpen?: () => void;
  /** Saved decorating pictures; grown-ups can remove them to make room. */
  pictures?: Pictures;
  /** The hub tree's season (device date, or a grown-up's pick). */
  season?: SeasonSetting;
  /**
   * A saved greeting card drawn as a PNG data URL (src/parent/cardExport.ts), for the Print and
   * Save image buttons. Without it a card has no such buttons. Drawn on the device; nothing is sent.
   */
  cardImage?: (p: SavedPicture) => Promise<string>;
  /** The Reading Cabin's phonics ladder (device-only); reset and removing a child forget it too. */
  phonics?: { forget(child: string): void };
  /** Optional Adaptive Learning Trail engine & mastery snapshot (device-only). */
  learning?: ParentLearningDeps;
  /**
   * "On this tablet" (src/core/installHelp.ts): installed or in the browser, saved for offline or
   * not, and how to install it on this device. Hidden when omitted.
   */
  install?: InstallSource;
  /**
   * In "On this tablet": the sharper map pictures that arrive in the background, a line about them and the
   * switch "Keep the download small" (src/core/packs.ts). Neither is shown while `setting` gives null.
   */
  packs?: { setting(): PackSetting | null };
  /**
   * The Voice setting, per child (src/core/voicePack.ts voiceChoices): the usual voice and every
   * confirmed voice set this device can play. Hidden while there is only the usual voice, so a child
   * never sees a voice they cannot use. `save` keeps a set outside the install for offline (a one-time
   * download a grown-up starts here; only offered while src/core/voiceDownload.ts switches it on).
   */
  voices?: {
    choices(): readonly VoiceChoiceItem[];
    save?(voice: string, onProgress: (done: number, total: number) => void): Promise<boolean>;
  };
  /**
   * "Keep the progress" (src/core/progressCopy.ts): save a copy of the progress as a file, and
   * bring one back. Hidden when omitted. Nothing is sent anywhere: the file goes through the
   * device's own download, share sheet and file picker (src/parent/copyFile.ts).
   */
  copy?: ParentCopyDeps;
}

export interface ParentCopyDeps {
  /** Where the progress is kept on this device (localStorage). */
  store: CopyStore;
  /** How this device saves the file; null where it has no way, and then there is no Save button. */
  saver: CopySaver | null;
  /** True in the iPad and Android apps, where the tablet's own backup also keeps the progress. */
  nativeApp: boolean;
  /** What the file picker offers (wider in the Android app). */
  accept?: string;
  /** The device's progress was replaced (a bring-back, or its undo): the game reads it again. */
  replaced(): void;
  /** The device clock; tests pass a fixed day. */
  today?: () => Date;
}

/** The words of "Keep the progress", for a parent: plain and short. */
export const COPY_WORDS = {
  title: 'Keep the progress',
  what: 'A copy is a small file with every child’s stars, stickers, levels and settings, and their first name if you typed one. It goes only where you put it: the game sends nothing anywhere. The grown-up PIN and the saved pictures are not in it. Bringing a copy back takes the children’s drawings off the easel on the map; My pictures stays as it is. A drawing that is only on the easel is lost.',
  save: 'Save a copy',
  bring: 'Bring back a copy',
  saved: (name: string) => `The copy is named ${name}. Look for it in this device’s downloads.`,
  shared: 'Done. The copy is where you chose to put it.',
  cancelled: 'No copy was saved.',
  failed: 'This device could not save a copy.',
  unreadable: 'That file could not be read. Nothing was changed.',
  holds: (s: CopySummary) => `This copy${savedWords(s) ? ` was saved on ${savedWords(s)}. It` : ''} holds ${holdsWords(s)}.`,
  replaces: (s: CopySummary) => `This replaces what is on this device: ${holdsWords(s)}.`,
  replace: 'Replace what is on this device',
  cancel: 'Cancel',
  kept: 'Nothing was changed.',
  done: 'The copy is on this device now. You can undo this until you leave the grown-ups’ area.',
  refused: 'This device could not take the copy. Nothing was changed.',
  undo: 'Undo',
  undone: 'What was on this device before is back, except the drawings on the easel. My pictures still has them, unless it was full.',
  move: 'To move to the tablet app: save a copy here, then open this page in the app and choose Bring back a copy.',
  backup: 'This tablet’s own backup also keeps the progress, if backup is turned on in the tablet’s settings. The game needs no account for that and sends nothing itself.',
  noSave: 'This app can’t save a copy as a file on this tablet. To bring progress here from the browser version, save a copy there and bring it back here.',
} as const;

const MODE_LABEL: Record<Mode, string> = { easy: 'Easy', hard: 'Hard', play: 'Play' };
const MODE_HELP: Record<Mode, string> = {
  easy: 'Easy: letters and pictures are shown to copy from, numbers up to 5.',
  hard: 'Hard: no letters to copy, numbers up to 20.',
  play: 'Play: no ladder and no wrong-answer pressure. The child explores, and still earns the star by finishing.',
};
const CONFIRM_MS = 4000;
/** While the game is still being saved for offline, "On this tablet" looks again this often (on the device; nothing is fetched). */
const OFFLINE_RECHECK_MS = 3000;

/** The small drawn pictures beside each install step (no image files; currentColor strokes). */
const STEP_SVG: Record<StepIcon, string> = {
  // iOS Share: a box open at the top with an arrow going up out of it.
  share: '<path d="M12 14H9v14h18V14h-3" /><path d="M18 21V5" /><path d="M13 10l5-5 5 5" />',
  // Add to Home Screen: a plus in a rounded square.
  add: '<rect x="7" y="7" width="22" height="22" rx="5" /><path d="M18 12v12M12 18h12" />',
  // The browser menu: three dots in a column.
  menu: '<circle cx="18" cy="9" r="2.4" fill="currentColor" /><circle cx="18" cy="18" r="2.4" fill="currentColor" /><circle cx="18" cy="27" r="2.4" fill="currentColor" />',
  // Install: a screen with an arrow coming down into it.
  install: '<rect x="5" y="8" width="26" height="18" rx="3" /><path d="M13 31h10" /><path d="M18 11v10" /><path d="M14 17l4 4 4-4" />',
  // Add to Dock: a row of app squares on a shelf.
  dock: '<path d="M4 28h28" /><rect x="7" y="17" width="7" height="7" rx="2" /><rect x="15" y="17" width="7" height="7" rx="2" /><rect x="23" y="17" width="7" height="7" rx="2" />',
  // The new icon on the home screen: a grid of app squares.
  home: '<rect x="7" y="7" width="9" height="9" rx="2.5" /><rect x="20" y="7" width="9" height="9" rx="2.5" /><rect x="7" y="20" width="9" height="9" rx="2.5" /><rect x="20" y="20" width="9" height="9" rx="2.5" fill="currentColor" />',
};
function stepIcon(icon: StepIcon): HTMLElement {
  const span = el('span', { className: 'p-step-icon' });
  span.setAttribute('aria-hidden', 'true');
  span.dataset.icon = icon;
  span.innerHTML = `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${STEP_SVG[icon]}</svg>`;
  return span;
}

const BAND_LABEL: Record<Band, string> = { a: 'A (3 to 5)', b: 'B (5 to 7)', c: 'C (7 to 9)', d: 'D (9 to 11)', e: 'E (11 and up)' };
const BAND_HELP: Record<Band, string> = {
  a: 'Band A: no reading. Every choice is a picture, a shape or a sound.',
  b: 'Band B: letters and numbers, always spoken.',
  c: 'Band C: reading short words is part of the game; everything is still spoken.',
  d: 'Band D: starts each game at its top level. Their badge wears a small big-kid mark.',
  e: 'Band E: the oldest band, also at the top level. Their badge wears the big-kid mark.',
};
const STYLE_LABEL: Record<Style, string> = { print: 'Print', cursive: 'Cursive' };
const HAND_LABEL: Record<Hand, string> = { right: 'Right', left: 'Left' };
const TEMPO_LABEL: Record<Tempo, string> = { normal: 'Normal', slow: 'Slow' };
const SEASON_LABEL: Record<SeasonChoice, string> = { auto: 'By date', winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' };
/** What a child is called on this page: their name, else their animal. */
const childName = (c: Child): string => c.name ?? BADGE_NAME[c.badge];

/** Names for the saved pictures list ("world/activity" to words). */
const PICTURE_NAME: Record<string, string> = {
  'christmas/trim-the-tree': 'Big tree',
  'christmas/gingerbread-house': 'Gingerbread house',
  'christmas/snow-friend': 'Snow friend',
  'christmas/sticker-scene': 'Sticker scene',
  'hanukkah/window': 'Hanukkah window',
  'kwanzaa/table': 'Kwanzaa table',
  'calm/coloring': 'Coloring page',
  'calm/free-draw': 'Drawing',
  'writing/greeting-card': 'Card',
};
/** A coloring page also names its page ("Coloring page: Fish"). */
const pictureName = (p: SavedPicture): string => {
  const base = PICTURE_NAME[p.activity] ?? 'Picture';
  return typeof p.scene.name === 'string' ? `${base}: ${p.scene.name}` : base;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

/** Plain-language summary of Ramble Hollow for grown-ups (behind the gate). */
function aboutSection(): HTMLElement {
  return el(
    'section',
    { className: 'p-about' },
    el('h2', { textContent: 'About Ramble Hollow' }),
    el('p', {
      textContent:
        'Ramble Hollow is a gentle storybook village where young children walk, play, and learn letters, phonics, numbers, and patterns.',
    }),
    el('p', {
      className: 'p-help',
      textContent:
        'It is completely free — no ads, no purchases, no accounts, and no data collected. All progress stays on this device, and there are no outside links on any kid screen.',
    }),
  );
}

/** The privacy policy, folded until a grown-up opens it (the stores ask for it inside the app). */
function privacySection(platform: AppPlatform): HTMLElement {
  const details = el(
    'details',
    { className: 'p-privacy' },
    el('summary', { textContent: 'Privacy policy' }),
    el('p', { className: 'p-help', textContent: `Updated ${PRIVACY_UPDATED}.` }),
  );
  for (const part of privacyPolicyFor(platform)) {
    details.append(el('h3', { textContent: part.heading }), ...part.text.map((t) => el('p', { textContent: t })));
  }
  return el('section', {}, el('h2', { textContent: 'Privacy' }), details);
}

function creditsSection(platform: AppPlatform): HTMLElement {
  const section = el('section', { className: 'p-credits' }, el('h2', { textContent: CREDITS.title }));
  for (const { heading, paragraphs } of creditsFor(platform)) {
    section.append(el('h3', { textContent: heading }), ...paragraphs.map((textContent) => el('p', { textContent })));
  }
  return section;
}

/** The gate's badge: a padlock between a grown-up and a child (pictures only). */
const GATE_BADGE_SVG =
  '<svg viewBox="0 0 160 96"><circle cx="30" cy="22" r="13" fill="#a0643a"/><rect x="14" y="38" width="32" height="50" rx="14" fill="#4a8fe0"/>' +
  '<circle cx="132" cy="44" r="10" fill="#e8c88a"/><rect x="120" y="57" width="24" height="31" rx="10" fill="#ff8a5c"/>' +
  '<path d="M64 46 V34 a16 16 0 0 1 32 0 V46" fill="none" stroke="#7a4a2a" stroke-width="8"/><rect x="54" y="44" width="52" height="44" rx="10" fill="#f2c230" stroke="#c9971a" stroke-width="4"/>' +
  '<circle cx="80" cy="62" r="6" fill="#7a4a2a"/><rect x="77" y="64" width="6" height="12" rx="3" fill="#7a4a2a"/></svg>';

/** What the gate keeps safe, as pictures with a few words for the grown-up. */
const GATE_PROTECTS: readonly { id: string; words: string; svg: string }[] = [
  {
    id: 'settings',
    words: 'Settings',
    svg: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="15" fill="none" stroke="#2b3a55" stroke-width="7" stroke-dasharray="6 5.8"/><circle cx="24" cy="24" r="9" fill="none" stroke="#2b3a55" stroke-width="5"/></svg>',
  },
  {
    id: 'progress',
    words: 'Progress',
    svg: '<svg viewBox="0 0 48 48"><rect x="8" y="26" width="8" height="14" rx="2" fill="#4a8fe0"/><rect x="20" y="17" width="8" height="23" rx="2" fill="#6fd14f"/><rect x="32" y="8" width="8" height="32" rx="2" fill="#f2c230"/></svg>',
  },
  {
    id: 'no-ads',
    words: 'No ads',
    svg: '<svg viewBox="0 0 48 48"><path d="M10 20 H18 L32 11 V37 L18 28 H10 Z" fill="#a0643a"/><circle cx="24" cy="24" r="19" fill="none" stroke="#e85d5d" stroke-width="5"/><path d="M11 37 L37 11" stroke="#e85d5d" stroke-width="5"/></svg>',
  },
  {
    id: 'no-buying',
    words: 'Nothing to buy',
    svg: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="11" fill="#f2c230" stroke="#c9971a" stroke-width="3"/><circle cx="24" cy="24" r="19" fill="none" stroke="#e85d5d" stroke-width="5"/><path d="M11 37 L37 11" stroke="#e85d5d" stroke-width="5"/></svg>',
  },
];

/**
 * The gate's number pads take a pointer click only when the finger also went
 * down on the pad. The pad replaces the Hold button while the finger is still
 * holding it, so lifting that finger would otherwise "tap" the key now under
 * it (a stray 5 on tablets, PANT-2403). Keyboard clicks (detail 0) always count.
 */
function pressedHere() {
  let down = false;
  return {
    watch(pad: HTMLElement): HTMLElement {
      pad.addEventListener('pointerdown', () => (down = true));
      return pad;
    },
    ok(e: Event): boolean {
      const took = (e as MouseEvent).detail === 0 || down;
      down = false;
      return took;
    },
  };
}

export class ParentArea {
  readonly root: HTMLDivElement;
  private gate: GrownUpGate;
  private readonly now: () => number;
  private didReset = false;
  /** The settings tab bar while it is on screen, and the way to stop its pill glide (renderTabBar). */
  private tabBar: HTMLElement | null = null;
  private stopPill: (() => void) | null = null;
  /** The hub tree's season was changed while the area was open (the hub redraws). */
  private seasonChanged = false;
  private confirmUntil = 0;
  private removeUntil = 0;
  /** The children as they were when the area opened, to tell whether anything changed. */
  private before = '';
  private holdRing!: HTMLDivElement;
  private activeTab: ParentTab = 'kids';
  private moreOpen = false;
  /** A voice set being saved for offline, and what the line under it says. */
  private voiceSave: { voice: string; text: string; busy: boolean } | null = null;
  private jumpQuery = '';
  /** Keep the progress: the line under the buttons, a checked copy waiting for a yes, and what a bring-back replaced. */
  private copyNote: { text: string; bad: boolean } | null = null;
  private copyPending: { copy: ProgressCopy; summary: CopySummary } | null = null;
  private copyUndo: Replaced | null = null;
  private lockWorldId: string = WORLDS[0]?.id ?? 'letters';
  private lockScope = 'world';

  constructor(
    private readonly host: HTMLElement,
    private readonly deps: ParentAreaDeps,
  ) {
    this.now = deps.now ?? (() => performance.now());
    this.gate = new GrownUpGate(deps.rng, deps.pinStore);
    this.root = el('div', { id: 'parent', hidden: true });
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Grown-ups');
    this.root.addEventListener('keydown', () => {
      this.keys = true;
    });
    // Taps inside the parent area never reach the game underneath.
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove'])
      this.root.addEventListener(type, (e) => e.stopPropagation());
    host.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  get unlocked(): boolean {
    return this.gate.isOpen;
  }

  get tab(): ParentTab {
    return this.activeTab;
  }

  /** Switch to a tab while settings are open. */
  selectTab(tab: ParentTab): void {
    this.activeTab = tab;
    if (this.isOpen && this.gate.isOpen) this.renderSettings();
  }

  /** A keyboard or a screen reader is in use (opened from the padlock's page mirror, or a key pressed here): focus follows the gate's steps. */
  private keys = false;

  /**
   * After a gate step is drawn, put a keyboard's focus on it (ui-redo slice 5):
   * the hold button, or the question's words (not a digit key: a held Space or
   * Enter from the hold would type into it), or the first settings tab.
   */
  private gateFocus(selector: string): void {
    if (!this.keys || typeof document === 'undefined') return;
    const target = this.root.querySelector<HTMLElement>(selector);
    if (!target) return;
    if (!target.matches('button, [tabindex]')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }

  /** Show the gate. The settings appear only after the gate is passed. */
  open(): void {
    if (this.isOpen) return;
    this.keys = typeof document !== 'undefined' && !!document.activeElement?.closest?.('#a11y-mirrors');
    this.gate.close();
    this.didReset = false;
    this.seasonChanged = false;
    this.activeTab = 'kids';
    this.moreOpen = false;
    this.jumpQuery = '';
    this.forgetCopy();
    this.syncLockDraft();
    this.before = this.childrenKey();
    this.root.hidden = false;
    this.host.dataset.parent = 'gate';
    this.renderGate();
    this.deps.onOpen?.();
  }

  close(): void {
    if (!this.isOpen) return;
    this.gate.close();
    this.forgetCopy();
    this.root.hidden = true;
    this.root.replaceChildren();
    this.host.dataset.parent = 'closed';
    delete this.host.dataset.parentTab;
    delete this.host.dataset.gate;
    this.deps.onClose?.({ reset: this.didReset, changed: this.didReset || this.seasonChanged || this.childrenKey() !== this.before });
  }

  /** Initialize the Area Lock dropdown draft from the active lock or current location. */
  private syncLockDraft(): void {
    const active = this.deps.areaLock?.lock ?? this.deps.currentLocation?.() ?? null;
    if (active && active.kind !== 'learning' && findWorld(active.worldId)) {
      this.lockWorldId = active.worldId;
      if (active.kind === 'activity') this.lockScope = `activity:${active.activityId}`;
      else if (active.zoneId) this.lockScope = `room:${active.zoneId}`;
      else this.lockScope = 'world';
    } else {
      this.lockWorldId = WORLDS[0]?.id ?? 'letters';
      this.lockScope = 'world';
    }
  }

  /** Who is playing and every child's settings (not their stars or skills, which only play changes). */
  private childrenKey(): string {
    const p = this.deps.progress;
    return JSON.stringify([p.child.id, p.children.map((c) => [c.id, c.badge, c.name, c.band, c.style, c.mode, c.hand, c.calm, Boolean(c.captions), Boolean(c.signWords), c.tempo, c.breaths])]);
  }

  /** A row of toggle buttons; the pressed one is `current`. */
  private toggles<T extends string>(attr: string, values: readonly T[], label: (v: T) => string, current: T, pick: (v: T) => void): HTMLElement {
    const buttons = values.map((v) => {
      // mt-press: the squeeze under the finger (src/ui/motion.css), still under reduced motion and Calm.
      const b = el('button', { type: 'button', className: 'p-toggle mt-press', textContent: label(v) });
      b.dataset[attr] = v;
      b.setAttribute('aria-pressed', String(v === current));
      b.addEventListener('click', () => {
        pick(v);
        this.renderSettings();
      });
      return b;
    });
    return el('div', { className: 'p-row', role: 'group' }, ...buttons);
  }

  private badgeButton(badge: Badge, className: string, opts: { bigKid?: boolean } = {}): HTMLButtonElement {
    const b = el('button', { type: 'button', className });
    b.setAttribute('aria-label', BADGE_NAME[badge]);
    const url = this.deps.badgeUrl?.(badge);
    if (url) b.append(el('img', { src: url, alt: '', draggable: false }));
    else b.textContent = BADGE_NAME[badge];
    if (opts.bigKid) {
      const mark = this.deps.bigKidUrl?.();
      if (mark) b.append(el('img', { src: mark, alt: '', draggable: false, className: 'p-big-kid' }));
      b.dataset.bigKid = '1';
    }
    return b;
  }

  /** The children on this tablet: tap one to make them the player (and edit them); add one while there is room. */
  private childrenRow(then: () => void): HTMLElement {
    const { progress } = this.deps;
    const me = progress.child;
    const kids = progress.children.map((c) => {
      const b = this.badgeButton(c.badge, 'p-child', { bigKid: isBigKid(c.band) });
      b.dataset.child = c.id;
      b.setAttribute('aria-pressed', String(c.id === me.id));
      b.append(el('span', { textContent: childName(c) }));
      b.setAttribute('aria-label', childName(c));
      b.addEventListener('click', () => {
        progress.selectChild(c.id);
        this.removeUntil = 0;
        then();
      });
      return b;
    });
    const free = progress.freeBadges();
    if (progress.children.length < MAX_CHILDREN && free[0]) {
      const add = el('button', { type: 'button', className: 'p-add', textContent: '+ Add a child' });
      add.addEventListener('click', () => {
        const id = progress.addChild(free[0]!, { mode: progress.mode });
        if (id) progress.selectChild(id);
        then();
      });
      kids.push(add);
    }
    return el('div', { className: 'p-row p-children', role: 'group' }, ...kids);
  }

  private closeButton(text: string): HTMLButtonElement {
    const b = el('button', { type: 'button', className: 'p-close', textContent: text });
    b.addEventListener('click', () => this.close());
    return b;
  }

  /**
   * The gate's way back to play: the cream chevron the sheets use (ui-redo
   * slice 4), a picture, not words. It sits in the card's lower corner on the
   * child's hand side; its name is for screen readers.
   */
  private chevronClose(): HTMLButtonElement {
    const b = el('button', { type: 'button', className: `p-close p-chevron p-chevron-${this.deps.progress.child.hand === 'left' ? 'left' : 'right'}` });
    b.setAttribute('aria-label', 'Back to play');
    b.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 19 L24 30 L35 19" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    b.addEventListener('click', () => this.close());
    return b;
  }

  /**
   * The top of every gate step: a big padlock and a grown-up beside a child
   * (pictures, so a child who can't read sees this is for a grown-up), then what
   * the gate keeps safe, as four pictures with short words for the grown-up.
   */
  private gateHeader(): HTMLElement {
    const lock = el('div', { className: 'p-gate-badge' });
    lock.setAttribute('aria-hidden', 'true');
    lock.innerHTML = GATE_BADGE_SVG;
    const protects = el(
      'ul',
      { className: 'p-protects' },
      ...GATE_PROTECTS.map((p) => {
        const li = el('li', { className: `p-protect p-protect-${p.id}` });
        const pic = el('span', { className: 'p-protect-pic' });
        pic.setAttribute('aria-hidden', 'true');
        pic.innerHTML = p.svg;
        li.append(pic, el('span', { className: 'p-protect-words', textContent: p.words }));
        return li;
      }),
    );
    protects.setAttribute('aria-label', 'Behind this gate');
    return el('div', { className: 'p-gate-side' }, lock, el('h1', { textContent: 'Grown-ups only' }), protects);
  }

  private renderGate(): void {
    const s = this.gate.state;
    if (s === 'open') return this.renderSettings();
    if (s === 'question') return this.renderQuestion();
    if (s === 'pin') return this.renderPin();
    this.host.dataset.gate = 'hold';

    const resting = this.gate.restLeft(this.now());
    this.holdRing = el('div', { className: 'p-ring' });
    const hold = el('button', { type: 'button', className: 'p-hold', textContent: resting > 0 ? 'Wait' : 'Hold' });
    hold.prepend(this.holdRing);
    if (resting > 0) {
      // Too many wrong answers: the hold rests a moment, so tapping at random gets nowhere.
      hold.disabled = true;
      hold.classList.add('is-resting');
      this.host.dataset.gate = 'resting';
      const again = () => {
        if (this.isOpen && this.gate.state === 'idle' && this.host.dataset.gate === 'resting') this.renderGate();
      };
      if (typeof window !== 'undefined') window.setTimeout(again, resting + 50);
    }
    hold.addEventListener('pointerdown', (e) => {
      const id = (e as PointerEvent).pointerId;
      try {
        if (id !== undefined) hold.setPointerCapture(id); // keep the hold even if the finger wobbles off
      } catch {
        // not a real pointer (tests): fine
      }
      this.gate.press(this.now());
      this.watchHold();
    });
    const letGo = () => {
      if (this.gate.state !== 'holding') return;
      this.gate.release(this.now());
      this.renderGate();
    };
    hold.addEventListener('pointerup', letGo);
    hold.addEventListener('pointercancel', letGo);
    hold.addEventListener('pointerleave', letGo);
    hold.addEventListener('contextmenu', (e) => e.preventDefault());
    // A keyboard holds it too (ui-redo slice 5): Space or Enter held down for the same 3 seconds.
    const isHoldKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
    hold.addEventListener('keydown', (e) => {
      if (!isHoldKey(e)) return;
      e.preventDefault();
      if (e.repeat || hold.disabled || this.gate.state === 'holding') return;
      this.gate.press(this.now());
      this.watchHold();
    });
    hold.addEventListener('keyup', (e) => {
      if (!isHoldKey(e)) return;
      e.preventDefault();
      letGo();
    });

    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-gate' },
        this.gateHeader(),
        el(
          'div',
          { className: 'p-gate-step' },
          el('p', { className: 'p-gate-ask', textContent: resting > 0 ? 'Too many tries. Wait a moment, then hold the button.' : 'Press and hold the button for 3 seconds.' }),
          hold,
        ),
        this.chevronClose(),
      ),
    );
    this.gateFocus(resting > 0 ? '.p-gate-ask' : '.p-hold');
  }

  /** Redraw the ring each frame while held, and move on as soon as 3 seconds have passed. */
  private watchHold(): void {
    const step = () => {
      if (!this.isOpen || this.gate.state !== 'holding') return;
      const state = this.gate.tick(this.now());
      if (state !== 'holding') return this.renderGate();
      this.holdRing.style.setProperty('--p', String(this.gate.holdProgress(this.now())));
      this.deps.frame?.(step);
    };
    step();
  }

  /** A number pad: big digit keys and a delete key. Calls `typed` with what has been typed so far. */
  private numberPad(className: string, typed: (digits: string) => void, max: number): HTMLElement {
    let digits = '';
    const pressed = pressedHere();
    const key = (d: string) => {
      const b = el('button', { type: 'button', className: className, textContent: d });
      b.addEventListener('click', (e) => {
        if (!pressed.ok(e) || digits.length >= max) return;
        digits += d;
        typed(digits);
      });
      return b;
    };
    const back = el('button', { type: 'button', className: `${className} p-num-back`, textContent: '⌫' });
    back.setAttribute('aria-label', 'Delete last digit');
    back.addEventListener('click', (e) => {
      if (!pressed.ok(e)) return;
      digits = digits.slice(0, -1);
      typed(digits);
    });
    return pressed.watch(el('div', { className: 'p-num-pad' }, ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(key), back, key('0')));
  }

  /** The second step: a two-step sum, answered on the number pad. It checks as soon as two digits are typed. */
  private renderQuestion(wrong = false): void {
    const sum = this.gate.sum!;
    this.host.dataset.gate = 'sum';
    const shown = el('p', { className: 'p-typed', textContent: '' });
    shown.setAttribute('aria-live', 'polite');
    const show = (d: string) => {
      shown.textContent = d.padEnd(ANSWER_DIGITS, '_').split('').join(' ');
    };
    show('');
    const pad = this.numberPad('p-num-key', (d) => {
      show(d);
      if (d.length < ANSWER_DIGITS) return;
      if (this.gate.answer(Number(d), this.now())) {
        this.renderSettings();
        this.gateFocus('.p-tab');
      } else if (this.gate.state === 'question') this.renderQuestion(true);
      else this.renderGate(); // too many wrong: back to the hold, which rests
    }, ANSWER_DIGITS);
    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-gate' },
        this.gateHeader(),
        el(
          'div',
          { className: 'p-gate-step' },
          el('p', { className: 'p-sum', textContent: `What is ${sum.a} + ${sum.b} + ${sum.c}?` }),
          shown,
          pad,
          el('p', { className: 'p-help p-wrong', hidden: !wrong, textContent: 'Not quite. Here is another one.' }),
        ),
        this.chevronClose(),
      ),
    );
    this.gateFocus('.p-sum');
  }

  /** The PIN keypad: big digit buttons, dots for what's typed, backspace and OK. */
  private renderPin(wrong = false): void {
    this.host.dataset.gate = 'pin';
    let typed = '';
    const dots = el('p', { className: 'p-pin-dots', textContent: '' });
    const wrongMsg = el('p', { className: 'p-help p-wrong', hidden: !wrong, textContent: 'Not quite. Try again.' });
    const update = () => {
      dots.textContent = typed.split('').map(() => '●').join(' ');
    };
    const submit = async () => {
      if (!validPin(typed)) return;
      const ok = await this.gate.answerPin(typed, this.now());
      if (ok) {
        this.renderSettings();
        this.gateFocus('.p-tab');
        return;
      }
      if (this.gate.state === 'pin') {
        this.renderPin(true);
      } else {
        this.renderGate(); // too many wrong: back to the hold, which rests
      }
    };
    const pressed = pressedHere();
    const digit = (d: string) => {
      const b = el('button', { type: 'button', className: 'p-pin-key', textContent: d });
      b.addEventListener('click', (e) => {
        if (pressed.ok(e) && typed.length < PIN_MAX) {
          typed += d;
          update();
        }
      });
      return b;
    };
    const backspace = el('button', { type: 'button', className: 'p-pin-key p-pin-back', textContent: '⌫' });
    backspace.setAttribute('aria-label', 'Delete last digit');
    backspace.addEventListener('click', (e) => {
      if (!pressed.ok(e)) return;
      typed = typed.slice(0, -1);
      update();
    });
    const ok = el('button', { type: 'button', className: 'p-pin-key p-pin-ok', textContent: 'OK' });
    ok.addEventListener('click', (e) => {
      if (pressed.ok(e)) void submit();
    });
    const keys = [
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit),
      backspace,
      digit('0'),
      ok,
    ];

    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-gate' },
        this.gateHeader(),
        el('div', { className: 'p-gate-step' }, el('p', { className: 'p-pin-ask', textContent: 'Type your PIN.' }), dots, pressed.watch(el('div', { className: 'p-pin-pad' }, ...keys)), wrongMsg),
        this.chevronClose(),
      ),
    );
    this.gateFocus('.p-pin-ask');
  }

  /**
   * The tab bar, kept while the settings card is open so the pill can glide from the old tab to
   * the new one (a bar drawn fresh would only show the pill in its new place). Its labels and selection are
   * brought up to date on every draw.
   */
  private renderTabBar(): HTMLElement {
    const tabList = this.deps.learning ? ALL_TABS : BASE_TABS;
    const labelOf = (id: ParentTab, label: string): string => (id === 'lock' && this.deps.areaLock?.locked ? `${label} ●` : label);
    const kept = this.tabBar;
    const keptTabs = kept ? [...kept.querySelectorAll<HTMLElement>('[role="tab"]')] : [];
    if (kept && kept.isConnected && keptTabs.map((b) => b.dataset.tab).join() === tabList.map((t) => t.id).join()) {
      tabList.forEach(({ id, label }, i) => {
        keptTabs[i].textContent = labelOf(id, label);
        keptTabs[i].setAttribute('aria-selected', String(this.activeTab === id));
      });
      return kept;
    }
    this.stopPill?.();
    const tabs = tabList.map(({ id, label }) => {
      const selected = this.activeTab === id;
      const b = el('button', {
        type: 'button',
        className: 'p-tab',
        textContent: labelOf(id, label),
      });
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(selected));
      b.dataset.tab = id;
      b.addEventListener('click', () => {
        if (this.activeTab === id) return;
        this.activeTab = id;
        this.renderSettings();
      });
      return b;
    });
    const bar = el('div', { className: 'p-tabs' }, ...tabs);
    bar.setAttribute('role', 'tablist');
    bar.setAttribute('aria-label', 'Grown-up sections');
    this.tabBar = bar;
    this.stopPill = pillGlide(bar);
    return bar;
  }

  private renderSettings(): void {
    this.host.dataset.parent = 'settings';
    this.host.dataset.parentTab = this.activeTab;

    let body: (Node | string)[];
    switch (this.activeTab) {
      case 'kids':
        body = this.kidsTabContent();
        break;
      case 'learning':
        body = this.learningTabContent();
        break;
      case 'jump':
        body = this.jumpTabContent();
        break;
      case 'lock':
        body = this.lockTabContent();
        break;
      case 'device':
        body = this.deviceTabContent();
        break;
    }

    const panel = el('div', { className: 'p-tab-panel' }, ...body);
    panel.setAttribute('role', 'tabpanel');
    panel.dataset.panel = this.activeTab;

    // While the settings card is up, everything round the tab bar is drawn again but the bar stays in place.
    const bar = this.renderTabBar();
    const card = bar.parentElement;
    if (card?.classList.contains('p-settings') && card.parentElement === this.root && this.root.childElementCount === 1) {
      for (const child of [...card.children]) if (child !== bar) child.remove();
      bar.before(el('h1', { textContent: 'Grown-ups' }), this.soundRow());
      bar.after(panel, this.closeButton('Back to play'));
      return;
    }
    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-settings' },
        el('h1', { textContent: 'Grown-ups' }),
        this.soundRow(),
        bar,
        panel,
        this.closeButton('Back to play'),
      ),
    );
  }

  private kidsTabContent(): (Node | string)[] {
    const { progress } = this.deps;
    const me = progress.child;
    const set = (settings: Parameters<Progress['updateChild']>[1]) => progress.updateChild(me.id, settings);

    const badges = BADGES.map((badge) => {
      const b = this.badgeButton(badge, 'p-badge', { bigKid: badge === me.badge && isBigKid(me.band) });
      b.dataset.badge = badge;
      b.setAttribute('aria-pressed', String(badge === me.badge));
      b.disabled = badge !== me.badge && !progress.freeBadges().includes(badge);
      b.addEventListener('click', () => {
        set({ badge });
        this.renderSettings();
      });
      return b;
    });

    const name = document.createElement('input');
    name.type = 'text';
    name.className = 'p-name';
    name.value = me.name ?? '';
    name.maxLength = MAX_NAME;
    name.placeholder = 'Optional';
    name.spellcheck = false;
    name.setAttribute('autocomplete', 'off');
    name.setAttribute('aria-label', 'First name');
    name.addEventListener('change', () => {
      set({ name: name.value });
      this.renderSettings();
    });

    const removing = this.now() < this.removeUntil;
    const remove = el('button', {
      type: 'button',
      className: `p-reset p-remove-child${removing ? ' p-confirm' : ''}`,
      textContent: removing ? `Tap again to remove ${childName(me)} and their stars` : `Remove ${childName(me)}`,
    });
    remove.hidden = progress.children.length <= 1;
    remove.addEventListener('click', () => {
      if (this.now() < this.removeUntil) {
        progress.removeChild(me.id);
        this.deps.phonics?.forget(me.id);
        this.deps.learning?.store.forget(me.id);
        void this.deps.pictures?.forget(me.id).catch(() => undefined);
        this.removeUntil = 0;
      } else {
        this.removeUntil = this.now() + CONFIRM_MS;
      }
      this.renderSettings();
    });

    const more = el(
      'details',
      { className: 'p-more-settings', open: this.moreOpen },
      el('summary', { textContent: 'Comfort & pacing options' }),
      el('h3', { textContent: 'Hand' }),
      this.toggles('hand', HANDS, (v) => HAND_LABEL[v], me.hand, (hand) => set({ hand })),
      el('h3', { textContent: 'Fewer animations' }),
      this.toggles('calm', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), me.calm ? 'on' : 'off', (v) => set({ calm: v === 'on' })),
      el('h3', { textContent: 'Music Pond drums' }),
      this.toggles('tempo', TEMPOS, (v) => TEMPO_LABEL[v], me.tempo, (tempo) => set({ tempo })),
      el('p', { className: 'p-help', textContent: 'Slow gives more time between beats and a wider window for each tap.' }),
      el('h3', { textContent: 'Breaths with Nubbin' }),
      this.toggles('breaths', BREATH_COUNTS.map(String), (v) => v, String(me.breaths), (v) => set({ breaths: Number(v) as (typeof BREATH_COUNTS)[number] })),
    );
    more.addEventListener('toggle', () => {
      this.moreOpen = more.open;
    });

    const confirming = this.now() < this.confirmUntil;
    const reset = el('button', {
      type: 'button',
      className: `p-reset${confirming ? ' p-confirm' : ''}`,
      textContent: confirming ? `Tap again to erase ${childName(me)}'s stars, hearts, stickers, finds and shop things, and take the drawing off the easel` : 'Reset progress',
    });
    reset.addEventListener('click', () => {
      if (this.now() < this.confirmUntil) {
        progress.reset();
        this.deps.phonics?.forget(me.id);
        this.deps.learning?.store.forget(me.id);
        void this.deps.pictures?.forget(me.id).catch(() => undefined);
        this.didReset = true;
        this.confirmUntil = 0;
      } else {
        this.confirmUntil = this.now() + CONFIRM_MS;
      }
      this.renderSettings();
    });

    const seeProgress = el('button', { type: 'button', className: 'p-see', textContent: 'See progress' });
    seeProgress.dataset.view = 'progress';
    seeProgress.addEventListener('click', () => this.renderProgress());

    const stars = progress.totalStars;
    return [
      el(
        'section',
        {},
        el('h2', { textContent: 'Children' }),
        this.childrenRow(() => this.renderSettings()),
        el('p', { className: 'p-help', textContent: `Up to ${MAX_CHILDREN}. With more than one, each child taps their own animal when the app starts.` }),
      ),
      el(
        'section',
        { className: 'p-child-settings' },
        el('h2', { textContent: `${childName(me)}'s settings` }),
        el('h3', { textContent: 'Animal' }),
        el('div', { className: 'p-row p-badges', role: 'group' }, ...badges),
        el('h3', { textContent: 'First name' }),
        name,
        el('p', { className: 'p-help p-name-note', textContent: nameNote(me) }),
        el('h3', { textContent: 'Age band' }),
        this.toggles('band', BANDS, (b) => BAND_LABEL[b], me.band, (band) => set({ band })),
        el('p', { className: 'p-help', textContent: BAND_HELP[me.band] }),
        el('h3', { textContent: 'Letters' }),
        this.toggles('style', STYLES, (v) => STYLE_LABEL[v], me.style, (style) => set({ style })),
        el('h3', { textContent: 'Mode' }),
        this.toggles('mode', MODES, (v) => MODE_LABEL[v], me.mode, (mode) => progress.setMode(mode)),
        el('p', { className: 'p-help', textContent: MODE_HELP[me.mode] }),
        el('h3', { textContent: 'Show words when the guide talks' }),
        this.toggles('captions', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), me.captions ? 'on' : 'off', (v) => set({ captions: v === 'on' })),
        el('p', { className: 'p-help', textContent: 'For a child who can’t hear the voice, or plays with the sound off: the words appear in a bubble as the guide says them.' }),
        el('h3', { textContent: 'Words on signs' }),
        this.toggles('signWords', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), me.signWords ? 'on' : 'off', (v) => set({ signWords: v === 'on' })),
        el('p', { className: 'p-help', textContent: 'The words under the signs on the home map, saying what each place and game teaches. Off keeps the map to pictures; turn on for a child who reads.' }),
        ...this.voiceSetting(me, set),
        more,
        remove,
      ),
      el(
        'section',
        {},
        el('h2', { textContent: 'Progress' }),
        el('p', { className: 'p-help p-stars', textContent: `${childName(me)}: ${stars} ${stars === 1 ? 'star' : 'stars'} earned so far.` }),
        el('p', { className: 'p-help p-wallet', textContent: walletText(progress.hearts, progress.starJar, progress.shopCount) }),
        tokensHelp(),
        el('div', { className: 'p-row' }, seeProgress, reset),
        el('p', {
          className: 'p-help',
          textContent: 'Progress is saved on this device only. Nothing is sent anywhere: no accounts, no ads, no tracking.',
        }),
      ),
    ];
  }

  private learningTabContent(): (Node | string)[] {
    const learn = this.deps.learning;
    if (!learn) {
      return [el('p', { className: 'p-help', textContent: 'Adaptive Learning Trail is not available here.' })];
    }

    const me = this.deps.progress.child;
    const cfg = learn.store.getConfig(me.id);
    const ladder = learn.readLadder?.(me.id);
    const summary = learn.store.parentSummary(me, ladder, this.now());

    // ── Launch & Focus-Lock actions ──
    const startBtn = el('button', {
      type: 'button',
      className: 'p-learn-start',
      textContent: '🏮 Start Learning Trail',
    });
    startBtn.dataset.learnStart = '1';
    startBtn.addEventListener('click', () => {
      this.close();
      learn.launchTrail({ presetId: cfg.presetId, locked: false });
    });

    const lockBtn = el('button', {
      type: 'button',
      className: 'p-learn-lock',
      textContent: '🔒 Lock Child to Trail',
    });
    lockBtn.dataset.learnLock = '1';
    lockBtn.addEventListener('click', () => {
      if (this.deps.areaLock) {
        const saved = this.deps.areaLock.set({ kind: 'learning', presetId: cfg.presetId });
        this.deps.onAreaLockChange?.(saved);
      }
      this.close();
      learn.launchTrail({ presetId: cfg.presetId, locked: true });
    });

    const actionRow = el('div', { className: 'p-learn-actions' }, startBtn, lockBtn);

    // ── 2-Tap Learning Preset picker ──
    const presetIds = LEARNING_PRESETS.map((p) => p.id);
    const presetLabels: Record<LearningPresetId, string> = Object.fromEntries(
      LEARNING_PRESETS.map((p) => [p.id, `${p.icon} ${p.label}`]),
    ) as Record<LearningPresetId, string>;
    const currentPreset = LEARNING_PRESETS.find((p) => p.id === cfg.presetId) ?? LEARNING_PRESETS[0]!;

    // ── Session Length, Pace & Calming Breathers ──
    const SESSION_OPTS: readonly string[] = ['0', '5', '10', '15'];
    const sessionLabel = (v: string) => (v === '0' ? 'Open' : `${v} min`);
    const PACE_OPTS: readonly ChallengePace[] = ['gentle', 'balanced', 'stretch'];
    const PACE_LABEL: Record<ChallengePace, string> = { gentle: 'Gentle', balanced: 'Balanced', stretch: 'Stretch' };

    // ── Mastery Summary Pills ──
    const masteryPill = (countVal: number, label: string, cls: string) =>
      el('div', { className: `p-mastery-pill ${cls}` }, el('strong', { textContent: String(countVal) }), el('span', { textContent: label }));

    const pills = el(
      'div',
      { className: 'p-mastery-pills' },
      masteryPill(summary.masteredCount, 'Mastered', 'is-mastered'),
      masteryPill(summary.steadyCount, 'Steady', 'is-steady'),
      masteryPill(summary.buildingCount, 'Building', 'is-building'),
      masteryPill(summary.dueReviewCount, 'Due Review', 'is-due'),
    );

    const skillBars = summary.topSkills.length
      ? el(
          'ul',
          { className: 'p-skill-bars' },
          ...summary.topSkills.map((sk) => {
            const fill = el('div', { className: 'p-skill-bar-fill' });
            fill.style.width = `${Math.round(sk.pEff * 100)}%`;
            return el(
              'li',
              { className: 'p-skill-bar-row' },
              el('span', { className: 'p-skill-bar-label', textContent: sk.label }),
              el('div', { className: 'p-skill-bar-track' }, fill),
              el('span', { className: 'p-skill-bar-band', textContent: sk.band.replace('-', ' ') }),
            );
          }),
        )
      : el('p', {
          className: 'p-help',
          textContent: `${childName(me)} hasn't logged adaptive rounds yet — mastery bars appear right after the first game.`,
        });

    // ── "Why Ramble Hollow picks this next" Explainability Card ──
    const top3 = summary.nextRecommendation.top3;
    const explainList = el(
      'ul',
      { className: 'p-explain-list' },
      ...top3.map((cand, idx) => {
        const b = cand.breakdown;
        const item = el(
          'li',
          { className: `p-explain-item${idx === 0 ? ' is-top' : ''}` },
          el(
            'div',
            { className: 'p-explain-head' },
            el('strong', { textContent: `${idx === 0 ? '★ Next: ' : `#${idx + 1} `}${cand.node.name}` }),
            el('span', {
              className: 'p-explain-pts',
              textContent: `${Math.round(cand.score)} pts · ZPD ${b.zpd} · Rev ${b.review} · Subj ${b.subject} · Var ${b.variety}`,
            }),
          ),
          el('p', { className: 'p-explain-why', textContent: cand.why }),
        );
        item.dataset.candidate = cand.node.key;
        return item;
      }),
    );

    const explainCard = el(
      'div',
      { className: 'p-explain-card' },
      el('h3', { textContent: 'Why Ramble Hollow picks this next' }),
      top3.length ? explainList : el('p', { className: 'p-help', textContent: 'No playable games in this preset.' }),
    );

    return [
      el(
        'section',
        { className: 'p-learning-section' },
        el('h2', { textContent: `${childName(me)}'s Learning Trail` }),
        el('p', {
          className: 'p-help',
          textContent: 'Offline, on-device adaptive engine: blends right-level practice, spaced review, and calm variety — zero cloud tracking.',
        }),
        actionRow,
        el('h3', { textContent: 'Trail focus preset' }),
        this.toggles('preset', presetIds, (id) => presetLabels[id], cfg.presetId, (presetId) => {
          learn.store.setConfig(me.id, { presetId });
        }),
        el('p', { className: 'p-help', textContent: currentPreset.description }),
        el('h3', { textContent: 'Session length' }),
        this.toggles('session', SESSION_OPTS, sessionLabel, String(cfg.sessionMinutes), (v) => {
          learn.store.setConfig(me.id, { sessionMinutes: Number(v) as TrailSessionMinutes });
        }),
        el('h3', { textContent: 'Challenge pace' }),
        this.toggles('pace', PACE_OPTS, (v) => PACE_LABEL[v], cfg.pace, (pace) => {
          learn.store.setConfig(me.id, { pace });
        }),
        el('h3', { textContent: 'Calming breathers when stuck' }),
        this.toggles('calmBreaks', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), cfg.calmBreaks ? 'on' : 'off', (v) => {
          learn.store.setConfig(me.id, { calmBreaks: v === 'on' });
        }),
      ),
      el(
        'section',
        { className: 'p-reading-path' },
        el('h2', { textContent: 'Reading path' }),
        el('p', { className: 'p-help p-reading-line', textContent: pathLine(pathSummary(ladder ?? freshRecord())) }),
        el('p', {
          className: 'p-help',
          textContent:
            'The path is at the Sound Bench in the Reading Cabin: stones for sounds, then blending, words, sentences and tiny stories (the sounds stones play now; the others arrive in coming updates). Two stars on a stone open the next one. The third star comes on a later visit, once each sound is sure, and a new set of sounds opens when the last set is sure.',
        }),
      ),
      el(
        'section',
        { className: 'p-learning-mastery' },
        el('h2', { textContent: 'Skill mastery & next picks' }),
        pills,
        skillBars,
        explainCard,
      ),
    ];
  }

  private jumpTabContent(): (Node | string)[] {
    const s = this.jumpSection();
    return s ? [s] : [el('p', { className: 'p-help', textContent: 'Quick jump is not available here.' })];
  }

  private lockTabContent(): (Node | string)[] {
    const out: (Node | string)[] = [this.staySection()];
    const area = this.areaLockSection();
    if (area) out.push(area);
    const pin = this.pinSection();
    if (pin) out.push(pin);
    if (!out.length) out.push(el('p', { className: 'p-help', textContent: 'Lock settings are not available here.' }));
    return out;
  }

  /** Draw the Lock tab again after something outside it changed (the tablet was pinned or unpinned). */
  refreshLock(): void {
    // Only while the tab itself is on screen: a PIN being typed (which replaces the sheet) is left alone.
    if (this.isOpen && this.gate.isOpen && this.activeTab === 'lock' && this.root.querySelector('.p-tab-panel[data-panel="lock"]')) this.renderSettings();
  }

  /**
   * Keep the tablet on Ramble Hollow (t-107; founder, 2026-12-26: "lock the device to the screen ... so
   * that the kid can more easily basically stay on the screen and you can hand it over without worrying
   * that they're going to get into another app"). In the Android app this is a switch: the tablet pins
   * the game to the screen, and the game waits behind a cover whenever it is not pinned. An iPad and a
   * browser cannot be asked by an app, so they get the steps for the tablet's own lock.
   */
  private staySection(): HTMLElement {
    const stay = this.deps.stay;
    const platform = this.deps.appPlatform ?? 'web';
    const section = el('section', { className: 'p-stay' }, el('h2', { textContent: 'Keep the tablet on Ramble Hollow' }));
    section.dataset.stay = stay?.available ? (stay.wanted ? 'on' : 'off') : 'steps';
    if (stay?.available) {
      const redraw = (): void => this.refreshLock();
      section.append(
        this.toggles('stayLock', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), stay.wanted ? 'on' : 'off', (v) => void (v === 'on' ? stay.turnOn() : stay.turnOff()).then(redraw, redraw)),
        el('p', {
          className: 'p-help p-stay-now',
          textContent: !stay.wanted
            ? stay.failed
              ? 'This tablet would not pin the game, so this is off.'
              : 'On: the tablet pins the game to the screen. Home, other apps and notifications stay closed, so a child cannot wander off into another app.'
            : stay.pinned
              ? 'On, and the game is pinned now.'
              : 'On, but not pinned yet. Close this and tap the padlock, then tap "Got it" when the tablet asks.',
        }),
        el('p', {
          className: 'p-help',
          textContent: 'Each time the game is opened it waits behind a padlock until it is pinned: tap the padlock, then "Got it", before you hand the tablet over.',
        }),
        el('p', { className: 'p-help', textContent: 'To leave: turn this off here, or hold Back and Overview together (on a tablet with no buttons, swipe up from the bottom and hold).' }),
        el('p', {
          className: 'p-help',
          textContent: 'For a lock a child cannot undo: in the tablet\'s Settings, search for "App pinning" (some tablets say "Pin app") and turn on asking for the PIN before unpinning.',
        }),
      );
      return section;
    }
    if (platform === 'ios') {
      section.append(el('p', { className: 'p-help', textContent: 'An iPad does this itself, with Guided Access. Home, other apps and notifications stay closed until you type a passcode.' }), steps(GUIDED_ACCESS_STEPS));
      return section;
    }
    if (platform === 'android') {
      section.append(el('p', { className: 'p-help', textContent: 'The tablet does this itself, with app pinning. Home, other apps and notifications stay closed until it is unpinned.' }), steps(PIN_BY_HAND_STEPS));
      return section;
    }
    section.append(
      el('p', { className: 'p-help', textContent: 'A web page cannot hold the screen, but the tablet can. The Ramble Hollow app from Google Play has a switch for it here.' }),
      el('details', { className: 'p-stay-how' }, el('summary', { textContent: 'On an iPad' }), steps(GUIDED_ACCESS_STEPS)),
      el('details', { className: 'p-stay-how' }, el('summary', { textContent: 'On an Android tablet' }), steps(PIN_BY_HAND_STEPS)),
    );
    return section;
  }

  /** The Voice setting for this child: only voices that can be heard now, and (with the switch on) ones to save. */
  private voiceSetting(me: Child, set: (settings: Parameters<Progress['updateChild']>[1]) => void): (Node | string)[] {
    const voices = this.deps.voices;
    if (!voices) return [];
    const all = voices.choices();
    const ready = all.filter((c) => c.ready);
    const toSave = voices.save ? all.filter((c) => c.canSave) : [];
    if (ready.length < 2 && toSave.length === 0) return [];
    const current = ready.some((c) => c.id === me.voice) ? me.voice! : DEFAULT_SET;
    const label = (id: string): string => ready.find((c) => c.id === id)?.label ?? id;
    const out: (Node | string)[] = [
      el('h3', { textContent: 'Voice' }),
      this.toggles('voice', ready.map((c) => c.id), label, current, (voice) => set({ voice })),
      el('p', { className: 'p-help', textContent: `Who reads the game to ${childName(me)}. Lines a voice has not recorded yet are read in the usual voice.` }),
    ];
    for (const c of toSave) {
      const saving = this.voiceSave?.voice === c.id ? this.voiceSave : null;
      const b = el('button', { type: 'button', className: 'p-toggle p-voice-save', textContent: saving?.busy ? `Saving ${c.label}…` : `Save ${c.label} for offline` });
      b.dataset.voiceSave = c.id;
      b.disabled = !!this.voiceSave?.busy;
      b.addEventListener('click', () => void this.saveVoice(c));
      out.push(el('div', { className: 'p-row' }, b));
      out.push(
        el('p', {
          className: 'p-help p-voice-save-note',
          textContent: saving?.text ?? `${c.label} is not saved on this tablet yet. Saving it is a one-time download (while online); after that it works offline.`,
        }),
      );
    }
    return out;
  }

  private async saveVoice(c: VoiceChoiceItem): Promise<void> {
    const save = this.deps.voices?.save;
    if (!save || this.voiceSave?.busy) return;
    this.voiceSave = { voice: c.id, text: `Saving ${c.label}…`, busy: true };
    this.renderSettings();
    const note = (): HTMLElement | null => this.host.querySelector(`[data-voice-save="${c.id}"]`)?.parentElement?.nextElementSibling as HTMLElement | null;
    const ok = await save(c.id, (done, total) => {
      if (this.voiceSave?.voice !== c.id) return;
      this.voiceSave.text = `Saving ${c.label}: ${done} of ${total}`;
      const p = note();
      if (p) p.textContent = this.voiceSave.text;
    });
    this.voiceSave = ok ? null : { voice: c.id, text: `${c.label} could not be saved. Try again while online.`, busy: false };
    if (this.activeTab === 'kids' && this.host.dataset.parentTab === 'kids') this.renderSettings();
  }

  /**
   * The sound, and its lock: above the tabs, so it is the first thing a grown-up meets after the gate
   * (founder, 2026-12-26: "it should be pretty super simple so that the parents can basically lock that
   * sound in whatever state"). On and Off set it; Lock holds it there, and the speaker button on the
   * game screen stops changing it until the lock is taken off here.
   */
  private soundRow(): HTMLElement {
    const { sound } = this.deps;
    const row = this.toggles('sound', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), sound.muted ? 'off' : 'on', (v) => sound.setMuted(v === 'off'));
    row.prepend(el('h2', { textContent: 'Sound' }));
    const section = el('section', { className: 'p-sound' }, row);
    const setLocked = sound.setLocked?.bind(sound);
    if (!setLocked) return section;
    const locked = !!sound.locked;
    const lock = el('button', { type: 'button', className: 'p-toggle p-sound-lock mt-press', textContent: locked ? 'Locked' : 'Lock it' });
    lock.dataset.soundLock = locked ? 'on' : 'off';
    lock.setAttribute('aria-pressed', String(locked));
    lock.addEventListener('click', () => {
      setLocked(!locked);
      this.renderSettings();
    });
    row.append(lock);
    section.append(
      el('p', {
        className: 'p-help',
        textContent: locked
          ? `Locked: the sound stays ${sound.muted ? 'off' : 'on'}. The speaker button on the game screen will not change it.`
          : 'Lock it to keep the sound as it is: the speaker button on the game screen stops changing it.',
      }),
    );
    return section;
  }

  private deviceTabContent(): (Node | string)[] {
    return [
      this.installSection(),
      this.copySection(),
      this.seasonSection(),
      this.picturesSection(),
      this.feedbackSection(),
      aboutSection(),
      privacySection(this.deps.appPlatform ?? 'web'),
      creditsSection(this.deps.appPlatform ?? 'web'),
      el('p', { className: 'p-help p-build', textContent: `Version ${BUILD}` }),
    ];
  }

  /**
   * Parental Area / Game Lock (PANT-2430): lock the child into a world, room,
   * or single activity so they stay focused until a grown-up unlocks it here.
   */
  private areaLockSection(): HTMLElement | string {
    const store = this.deps.areaLock;
    if (!store) return '';

    const applyLock = (next: AreaLock | null) => {
      const saved = store.set(next);
      this.deps.onAreaLockChange?.(saved);
      if (saved) {
        this.close();
      } else {
        this.syncLockDraft();
        this.renderSettings();
      }
    };

    const status = el('p', { className: 'p-lock-status', textContent: store.describe() });
    status.dataset.locked = store.locked ? '1' : '0';

    const quickRow: HTMLElement[] = [];
    if (store.locked) {
      const unlock = el('button', { type: 'button', className: 'p-see p-lock-clear', textContent: 'Unlock (free play)' });
      unlock.dataset.lockClear = '1';
      unlock.addEventListener('click', () => applyLock(null));
      quickRow.push(unlock);
    }

    const here = this.deps.currentLocation?.() ?? null;
    if (here) {
      const hereBtn = el('button', {
        type: 'button',
        className: 'p-see p-lock-current',
        textContent: `Lock here (${describeAreaLock(here).replace(/^Locked to /, '')})`,
      });
      hereBtn.dataset.lockCurrent = '1';
      hereBtn.addEventListener('click', () => applyLock(here));
      quickRow.push(hereBtn);
    }

    const worldSelect = document.createElement('select');
    worldSelect.className = 'p-select';
    worldSelect.dataset.lockWorld = '1';
    worldSelect.setAttribute('aria-label', 'Choose a place to lock');
    for (const w of WORLDS) {
      const opt = document.createElement('option');
      opt.value = w.id;
      opt.textContent = worldLabel(w.id);
      if (w.id === this.lockWorldId) opt.selected = true;
      worldSelect.append(opt);
    }

    const selectedWorld = findWorld(this.lockWorldId) ?? WORLDS[0]!;
    const scopeSelect = document.createElement('select');
    scopeSelect.className = 'p-select';
    scopeSelect.dataset.lockScope = '1';
    scopeSelect.setAttribute('aria-label', 'Choose whole place, room, or single game');

    const fillScopes = () => {
      const w = findWorld(this.lockWorldId) ?? WORLDS[0]!;
      const zones = zonesOf(w);
      const acts = allActivities(w).filter((a) => a.kind);
      const options: { value: string; label: string }[] = [{ value: 'world', label: `Whole world (${worldLabel(w.id)})` }];
      if (zones.length > 1) {
        for (const z of zones) options.push({ value: `room:${z.id}`, label: `Room: ${zoneLabel(z.id)}` });
      }
      for (const a of acts) {
        if (a.kind) options.push({ value: `activity:${a.id}`, label: `Single game: ${gameName(a.kind)}` });
      }
      if (!options.some((o) => o.value === this.lockScope)) this.lockScope = 'world';
      scopeSelect.replaceChildren(
        ...options.map((o) => {
          const opt = document.createElement('option');
          opt.value = o.value;
          opt.textContent = o.label;
          if (o.value === this.lockScope) opt.selected = true;
          return opt;
        }),
      );
    };
    fillScopes();

    worldSelect.addEventListener('change', () => {
      this.lockWorldId = worldSelect.value;
      this.lockScope = 'world';
      fillScopes();
    });
    scopeSelect.addEventListener('change', () => {
      this.lockScope = scopeSelect.value;
    });

    const lockBtn = el('button', { type: 'button', className: 'p-lock-apply', textContent: 'Lock to selection' });
    lockBtn.dataset.lockApply = '1';
    lockBtn.addEventListener('click', () => {
      const wId = worldSelect.value || selectedWorld.id;
      const scope = scopeSelect.value || 'world';
      if (scope.startsWith('activity:')) {
        applyLock({ kind: 'activity', worldId: wId, activityId: scope.slice('activity:'.length) });
      } else if (scope.startsWith('room:')) {
        applyLock({ kind: 'world', worldId: wId, zoneId: scope.slice('room:'.length) });
      } else {
        applyLock({ kind: 'world', worldId: wId });
      }
    });

    const controls = el(
      'div',
      { className: 'p-lock-form' },
      el('label', { className: 'p-field' }, el('span', { textContent: 'Place' }), worldSelect),
      el('label', { className: 'p-field' }, el('span', { textContent: 'Room or game' }), scopeSelect),
      lockBtn,
    );

    return el(
      'section',
      { className: 'p-area-lock' },
      el('h2', { textContent: 'Area & game lock' }),
      status,
      quickRow.length ? el('div', { className: 'p-row p-lock-quick' }, ...quickRow) : '',
      controls,
      el('p', {
        className: 'p-help',
        textContent: 'While locked, the home door, map, and sticker book stay hidden. Only the grown-ups padlock stays reachable.',
      }),
    );
  }

  /** Playtest & feedback report tool: toggle the floating capture button or open saved reports. */
  private feedbackSection(): HTMLElement | string {
    const fb = this.deps.feedback;
    if (!fb) return '';
    const open = el('button', { type: 'button', className: 'p-see', textContent: 'Open feedback tray' });
    open.dataset.view = 'feedback';
    open.addEventListener('click', () => {
      this.close();
      fb.openTray();
    });
    const note = el('p', {
      className: 'p-help',
      textContent: 'Take mini screenshots and add comments while playing. Saved on this device only until you choose to export or share.',
    });
    void fb.counts().then(({ total, unsent }) => {
      if (total > 0) open.textContent = `Open feedback tray (${unsent} unsent · ${total} saved)`;
    });
    return el(
      'section',
      { className: 'p-feedback' },
      el('h2', { textContent: 'Feedback & playtest' }),
      el('h3', { textContent: 'Screenshot button on screen' }),
      this.toggles('feedback', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), fb.enabled() ? 'on' : 'off', (v) => fb.setEnabled(v === 'on')),
      open,
      note,
    );
  }

  /**
   * "On this tablet" (triage t-025): whether the game runs as an installed app, whether it is saved
   * for offline play, and the steps to install it on this device (none once it runs as the app).
   * The offline line is read on the device and looked at again while the save is still going.
   */
  private installSection(): HTMLElement | string {
    const src = this.deps.install;
    if (!src) return '';
    const installed = src.installed();
    const appLine = el('p', { className: 'p-install-state', textContent: installed ? INSTALLED_WORDS.yes : INSTALLED_WORDS.no });
    appLine.dataset.installed = installed ? 'yes' : 'no';
    const offlineLine = el('p', { className: 'p-install-state', textContent: 'Checking for offline…' });
    offlineLine.dataset.offline = 'checking';
    offlineLine.setAttribute('aria-live', 'polite');
    const section = el('section', { className: 'p-install' }, el('h2', { textContent: 'On this tablet' }), appLine, offlineLine);

    const look = (first: boolean) => {
      // Stop once the grown-ups area moved on (another tab, closed): this line is gone.
      if (!first && !offlineLine.isConnected) return;
      void src.offline().then((state: OfflineState) => {
        offlineLine.dataset.offline = state;
        offlineLine.textContent = OFFLINE_WORDS[state];
        if (state === 'saving' || state === 'unavailable') window.setTimeout(() => look(false), OFFLINE_RECHECK_MS);
      });
    };
    look(true);
    const sharp = this.deps.packs?.setting();
    if (sharp) section.append(...this.sharpPictures(sharp));

    const help = el('div', { className: 'p-install-help' });
    const drawHelp = () => {
      const what = installHelp(src.platform(), { installed, canPrompt: src.canPrompt(), justInstalled: src.justInstalled() });
      help.dataset.platform = src.platform();
      help.dataset.steps = what ? (what.offered ? 'button' : 'steps') : 'none';
      if (!what) {
        help.replaceChildren();
        return;
      }
      const kids: HTMLElement[] = [el('p', { className: 'p-help p-install-lead', textContent: what.lead })];
      if (what.steps.length > 0) {
        kids.push(el('ol', { className: 'p-install-steps' }, ...what.steps.map((step) => el('li', {}, stepIcon(step.icon), el('span', { textContent: step.text })))));
      }
      if (what.button) {
        const go = el('button', { type: 'button', className: 'p-install-go', textContent: 'Install' });
        // Said when the browser has no install box to show (a managed browser): the button never does nothing.
        const none = el('p', { className: 'p-help p-install-none', textContent: '' });
        none.setAttribute('aria-live', 'polite');
        none.hidden = true;
        go.addEventListener('click', () => {
          if (!src.canPrompt()) {
            none.textContent = what.noOffer ?? '';
            none.hidden = false;
            return;
          }
          go.disabled = true;
          void src.prompt().then(drawHelp);
        });
        kids.push(go, none);
      }
      help.replaceChildren(...kids);
    };
    drawHelp();
    // The browser's offer can come (or go, once used) while this page is open.
    const stop = src.onChange(() => {
      if (help.isConnected) drawHelp();
      else stop();
    });
    section.append(help, el('p', { className: 'p-help p-install-kept', textContent: KEPT_WORDS[this.deps.appPlatform && this.deps.appPlatform !== 'web' ? 'app' : 'browser'] }));
    return section;
  }

  /** The sharper map pictures (src/core/packs.ts): how many are here, counted on while the page is open, and the switch. */
  private sharpPictures(setting: PackSetting): HTMLElement[] {
    const line = el('p', { className: 'p-install-state', hidden: true });
    line.dataset.packs = '';
    line.setAttribute('aria-live', 'polite');
    const look = () =>
      void setting.line().then((words) => {
        if ((words ?? '') !== line.textContent) line.textContent = words ?? '';
        line.hidden = words === null;
        window.setTimeout(() => {
          if (line.isConnected) look();
        }, OFFLINE_RECHECK_MS);
      });
    look();
    return [
      line,
      el('h3', { textContent: 'Keep the download small' }),
      this.toggles('smallDownload', ['on', 'off'] as const, (v) => (v === 'on' ? 'On' : 'Off'), setting.small ? 'on' : 'off', (v) => setting.setSmall(v === 'on')),
    ];
  }

  /** Undo lasts only while the grown-ups' area is open: leaving it forgets what a bring-back replaced. */
  private forgetCopy(): void {
    this.copyNote = null;
    this.copyPending = null;
    this.copyUndo = null;
  }

  /**
   * Draw the Device tab again after a copy step, then bring the answer (the question to confirm, or
   * the line that says what happened) back into view: a redraw starts the panel at the top, and on
   * a short screen this section sits below the fold.
   */
  private redrawCopy(section: HTMLElement): void {
    if (!section.isConnected || this.activeTab !== 'device') return;
    this.renderSettings();
    const shown = this.root.querySelector<HTMLElement>('.p-copy-ask') ?? this.root.querySelector<HTMLElement>('.p-copy-note:not([hidden])');
    shown?.scrollIntoView?.({ block: 'center' });
  }

  /**
   * "Keep the progress": save a copy of the progress as a file, and bring one back (replacing what
   * is here, after a look at what the file holds and a yes; one Undo until the area closes). A file
   * that is not a copy this build can read is refused and nothing changes (src/core/progressCopy.ts).
   */
  private copySection(): HTMLElement | string {
    const dep = this.deps.copy;
    if (!dep) return '';
    const section = el('section', { className: 'p-copy' }, el('h2', { textContent: COPY_WORDS.title }), el('p', { className: 'p-help', textContent: COPY_WORDS.what }));
    section.dataset.copy = this.copyPending ? 'confirm' : this.copyUndo ? 'done' : 'idle';
    const say = (text: string, bad = false) => {
      this.copyNote = { text, bad };
      this.redrawCopy(section);
    };

    const pending = this.copyPending;
    if (pending) {
      const replace = el('button', { type: 'button', className: 'p-reset p-confirm p-copy-replace', textContent: COPY_WORDS.replace });
      replace.addEventListener('click', () => {
        this.copyPending = null;
        try {
          this.copyUndo = applyCopy(dep.store, pending.copy);
        } catch {
          say(COPY_WORDS.refused, true);
          return;
        }
        this.didReset = true;
        // The copy's children have the same ids as the ones they replace: no drawing may hang for another child.
        this.clearEasel();
        dep.replaced();
        say(COPY_WORDS.done);
      });
      const cancel = el('button', { type: 'button', className: 'p-see p-copy-cancel', textContent: COPY_WORDS.cancel });
      cancel.addEventListener('click', () => {
        this.copyPending = null;
        say(COPY_WORDS.kept);
      });
      const ask = el(
        'div',
        { className: 'p-copy-ask' },
        el('p', { className: 'p-copy-holds', textContent: COPY_WORDS.holds(pending.summary) }),
        el('p', { className: 'p-copy-replaces', textContent: COPY_WORDS.replaces(summarize(this.deps.progress.snapshot())) }),
        el('div', { className: 'p-row' }, cancel, replace),
      );
      ask.setAttribute('role', 'group');
      ask.setAttribute('aria-label', COPY_WORDS.bring);
      section.append(ask);
      return section;
    }

    const row = el('div', { className: 'p-row' });
    const saver = dep.saver;
    if (saver) {
      const save = el('button', { type: 'button', className: 'p-see p-copy-save', textContent: COPY_WORDS.save });
      save.addEventListener('click', () => {
        const now = (dep.today ?? (() => new Date()))();
        const name = copyFileName(now);
        save.disabled = true;
        void saver.save(name, copyText(makeCopy(dep.store, now))).then((outcome) => {
          if (outcome === 'saved') say(COPY_WORDS.saved(name));
          else if (outcome === 'shared') say(COPY_WORDS.shared);
          else if (outcome === 'cancelled') say(COPY_WORDS.cancelled);
          else say(COPY_WORDS.failed, true);
        });
      });
      row.append(save);
    }

    const pick = document.createElement('input');
    pick.type = 'file';
    pick.className = 'p-copy-file';
    pick.accept = dep.accept ?? COPY_ACCEPT;
    pick.hidden = true;
    pick.setAttribute('aria-label', COPY_WORDS.bring);
    pick.addEventListener('change', () => {
      const file = pick.files?.[0];
      if (!file) return;
      void readCopyFile(file).then((read) => {
        if (!read.ok) {
          say(read.reason === 'too-big' ? REFUSAL_WORDS['too-big'] : COPY_WORDS.unreadable, true);
          return;
        }
        const checked = checkCopy(read.text);
        if (!checked.ok) {
          say(REFUSAL_WORDS[checked.reason], true);
          return;
        }
        this.copyNote = null;
        this.copyPending = { copy: checked.copy, summary: checked.summary };
        this.redrawCopy(section);
      });
    });
    const bring = el('button', { type: 'button', className: 'p-see p-copy-bring', textContent: COPY_WORDS.bring });
    bring.addEventListener('click', () => pick.click());
    row.append(bring, pick);

    const before = this.copyUndo;
    if (before) {
      const undo = el('button', { type: 'button', className: 'p-reset p-copy-undo', textContent: COPY_WORDS.undo });
      undo.addEventListener('click', () => {
        undoCopy(dep.store, before);
        this.copyUndo = null;
        this.didReset = true;
        dep.replaced();
        say(COPY_WORDS.undone);
      });
      row.append(undo);
    }
    section.append(row);

    const note = el('p', { className: 'p-help p-copy-note', textContent: this.copyNote?.text ?? '' });
    note.setAttribute('role', 'status');
    note.dataset.bad = this.copyNote?.bad ? 'yes' : 'no';
    note.hidden = !this.copyNote;
    section.append(note);

    if (!saver) section.append(el('p', { className: 'p-help p-copy-nosave', textContent: COPY_WORDS.noSave }));
    section.append(el('p', { className: `p-help ${dep.nativeApp ? 'p-copy-backup' : 'p-copy-move'}`, textContent: dep.nativeApp ? COPY_WORDS.backup : COPY_WORDS.move }));
    return section;
  }

  /** The season the hub's tree shows: the device date, or a grown-up's pick (for the southern hemisphere, say). */
  private seasonSection(): HTMLElement | string {
    const season = this.deps.season;
    if (!season) return '';
    return el(
      'section',
      {},
      el('h2', { textContent: 'Season' }),
      this.toggles('season', SEASON_CHOICES, (v) => SEASON_LABEL[v], season.choice, (v) => {
        season.set(v);
        this.seasonChanged = true;
      }),
      el('p', { className: 'p-help', textContent: "The tree on Learning Lane follows this device's date (northern seasons). Pick a season to change it." }),
    );
  }

  /**
   * Every place, folded by default into one clean accordion per world with live
   * search so grown-ups never face a 120-button wall (PANT-2483).
   */
  private jumpSection(): HTMLElement | string {
    const jump = this.deps.jump;
    if (!jump) return '';

    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'p-jump-search';
    search.placeholder = jump.studio ? 'Search places, games or studios…' : 'Search places or games…';
    search.value = this.jumpQuery;
    search.setAttribute('aria-label', jump.studio ? 'Search places, games or studios' : 'Search places or games');

    const rows: { el: HTMLElement; details?: HTMLDetailsElement; placeText: string; acts: { btn: HTMLButtonElement; text: string }[] }[] = [];

    const places = PLACES.map((place) => {
      const open = isOpen(place);
      const world = findWorld(place.id);
      const go = el('button', {
        type: 'button',
        className: 'p-jump-place',
        textContent: open ? place.name : `${place.name} (coming soon)`,
      });
      go.dataset.place = place.id;
      go.dataset.open = open ? '1' : '0';
      go.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        jump.place(place.id);
      });

      const acts = (world ? allActivities(world) : []).map((a) => {
        const name = a.kind ? gameName(a.kind) : a.id;
        const b = el('button', { type: 'button', className: 'p-jump-act', textContent: name });
        b.dataset.place = place.id;
        b.dataset.activity = a.id;
        b.addEventListener('click', () => {
          this.close();
          jump.activity(place.id, a.id);
        });
        return { btn: b, text: `${name} ${a.id}`.toLowerCase() };
      });
      // The place's studios, beside its games: a sign in the place was the only way to one (triage t-110).
      const goStudio = jump.studio?.bind(jump);
      const studios = (goStudio ? studiosOf(place.id) : []).map((studio) => {
        const b = el('button', { type: 'button', className: 'p-jump-studio', textContent: studio.name });
        b.dataset.place = place.id;
        b.dataset.studio = studio.id;
        b.addEventListener('click', () => {
          this.close();
          goStudio!(studio.id);
        });
        return { btn: b, text: studioSearchText(studio) };
      });
      const items = [...acts, ...studios];

      if (!items.length) {
        const item = el('div', { className: 'p-jump-world p-jump-coming' }, go);
        item.dataset.place = place.id;
        rows.push({ el: item, placeText: `${place.name} ${place.id}`.toLowerCase(), acts: items });
        return item;
      }

      const count = [`${acts.length} ${acts.length === 1 ? 'game' : 'games'}`, ...(studios.length ? [`${studios.length} ${studios.length === 1 ? 'studio' : 'studios'}`] : [])].join(', ');
      const summary = el('summary', { className: 'p-jump-summary' }, go, el('span', { className: 'p-jump-count', textContent: count }));
      const details = el(
        'details',
        { className: 'p-jump-world' },
        summary,
        el('div', { className: 'p-jump-acts' }, ...items.map((a) => a.btn)),
      );
      details.dataset.place = place.id;
      rows.push({ el: details, details, placeText: `${place.name} ${place.id}`.toLowerCase(), acts: items });
      return details;
    });

    const empty = el('p', { className: 'p-help p-jump-empty', hidden: true, textContent: 'No matching places or games.' });

    const applyFilter = () => {
      const q = search.value.trim().toLowerCase();
      this.jumpQuery = search.value;
      let shown = 0;
      for (const r of rows) {
        if (!q) {
          r.el.hidden = false;
          for (const a of r.acts) a.btn.hidden = false;
          shown++;
          continue;
        }
        const placeMatch = r.placeText.includes(q);
        let anyAct = false;
        for (const a of r.acts) {
          const match = placeMatch || a.text.includes(q);
          a.btn.hidden = !match;
          if (match) anyAct = true;
        }
        const visible = placeMatch || anyAct;
        r.el.hidden = !visible;
        if (r.details && visible && anyAct) r.details.open = true;
        if (visible) shown++;
      }
      empty.hidden = shown > 0;
    };

    search.addEventListener('input', applyFilter);
    if (this.jumpQuery) applyFilter();

    return el(
      'section',
      { className: 'p-jumps' },
      el('h2', { textContent: 'Jump to a place' }),
      el('p', { className: 'p-help', textContent: jump.studio ? 'Tap a place name to go there, or open a place to jump straight to a game or a studio (the train table, the band jam).' : 'Tap a place name to go there, or open a place to jump straight to a game.' }),
      search,
      ...places,
      empty,
    );
  }

  /**
   * The grown-up PIN section: set, change or remove the optional PIN that replaces
   * the sum on the gate. Setting or changing asks for the PIN twice to confirm.
   * Removing is a settings action (already behind the gate).
   */
  private pinSection(): HTMLElement | string {
    const store = this.deps.pinStore;
    if (!store) return '';
    const hasPin = store.hasPin;

    const section = el('section', {}, el('h2', { textContent: 'Grown-up PIN' }));

    if (hasPin) {
      section.append(
        el('p', { className: 'p-help', textContent: 'A PIN is set. The gate asks for it instead of a sum.' }),
      );
      const change = el('button', { type: 'button', className: 'p-see', textContent: 'Change PIN' });
      change.addEventListener('click', () => this.renderPinSetup(store, 'change'));
      const remove = el('button', { type: 'button', className: 'p-reset', textContent: 'Remove PIN' });
      remove.addEventListener('click', () => {
        store.clear();
        this.renderSettings();
      });
      section.append(el('div', { className: 'p-row' }, change, remove));
    } else {
      section.append(
        el('p', { className: 'p-help', textContent: 'No PIN set. The gate asks a sum. Set a PIN so older children cannot open settings.' }),
      );
      const set = el('button', { type: 'button', className: 'p-see', textContent: 'Set a PIN' });
      set.addEventListener('click', () => this.renderPinSetup(store, 'set'));
      section.append(set);
    }
    section.append(
      el('p', { className: 'p-help', textContent: `${PIN_MIN} to ${PIN_MAX} digits. Stored on this device only, as a hash — never plaintext. If you forget it, clear the app's storage to start over.` }),
    );
    return section;
  }

  /** The set/change PIN form: type the new PIN twice, then save. */
  private renderPinSetup(store: PinStore, mode: 'set' | 'change'): void {
    let first = '';
    let second = '';
    let step: 'first' | 'second' = 'first';

    const dots = el('p', { className: 'p-pin-dots', textContent: '' });
    const prompt = el('p', { textContent: mode === 'set' ? 'Choose a PIN.' : 'Type the new PIN.' });
    const error = el('p', { className: 'p-help p-wrong', hidden: true, textContent: '' });
    const update = () => {
      const current = step === 'first' ? first : second;
      dots.textContent = current.split('').map(() => '●').join(' ');
    };
    const submit = async () => {
      const current = step === 'first' ? first : second;
      if (!validPin(current)) {
        error.textContent = `The PIN must be ${PIN_MIN} to ${PIN_MAX} digits.`;
        error.hidden = false;
        return;
      }
      if (step === 'first') {
        step = 'second';
        prompt.textContent = 'Type it again to confirm.';
        error.hidden = true;
        update();
        return;
      }
      if (first !== second) {
        error.textContent = 'The two PINs do not match. Start over.';
        error.hidden = false;
        first = '';
        second = '';
        step = 'first';
        prompt.textContent = mode === 'set' ? 'Choose a PIN.' : 'Type the new PIN.';
        update();
        return;
      }
      await store.set(first);
      this.renderSettings();
    };
    const digit = (d: string) => {
      const b = el('button', { type: 'button', className: 'p-pin-key', textContent: d });
      b.addEventListener('click', () => {
        const current = step === 'first' ? first : second;
        if (current.length < PIN_MAX) {
          if (step === 'first') first += d;
          else second += d;
          update();
        }
      });
      return b;
    };
    const backspace = el('button', { type: 'button', className: 'p-pin-key p-pin-back', textContent: '⌫' });
    backspace.setAttribute('aria-label', 'Delete last digit');
    backspace.addEventListener('click', () => {
      if (step === 'first') first = first.slice(0, -1);
      else second = second.slice(0, -1);
      update();
    });
    const ok = el('button', { type: 'button', className: 'p-pin-key p-pin-ok', textContent: 'OK' });
    ok.addEventListener('click', () => void submit());
    const keys = [
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit),
      backspace,
      digit('0'),
      ok,
    ];
    const cancel = el('button', { type: 'button', className: 'p-close', textContent: 'Cancel' });
    cancel.addEventListener('click', () => this.renderSettings());

    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-gate' },
        el('h1', { textContent: mode === 'set' ? 'Set a PIN' : 'Change PIN' }),
        prompt,
        dots,
        el('div', { className: 'p-pin-pad' }, ...keys),
        error,
        cancel,
      ),
    );
  }

  /** The Progress page (plan section 3): per place and per skill, for one child at a time. */
  private renderProgress(): void {
    this.host.dataset.parent = 'progress';
    const me = this.deps.progress.child;
    const report = childReport(me);

    const head = el('tr', {}, ...['Place', 'Stars', 'At top level', 'Last played'].map((t) => el('th', { textContent: t, scope: 'col' })));
    const rows = report.areas.map((a) => {
      const tr = el(
        'tr',
        {},
        el('th', { textContent: a.name, scope: 'row' }),
        el('td', { textContent: `${a.stars} of ${a.total}` }),
        el('td', { textContent: `${a.atTop} of ${a.activities}` }),
        el('td', { textContent: a.lastDay ? dayWords(a.lastDay) : 'Not yet' }),
      );
      tr.dataset.area = a.id;
      return tr;
    });

    const skills = report.skills.map((sk) => {
      const li = el(
        'li',
        {},
        el('strong', { textContent: sk.label }),
        el('span', { textContent: `Now at ${sk.level}.` }),
        el('span', { className: 'p-help', textContent: `Recently: ${sk.recent.map((r) => `${r.name} (${dayWords(r.day)})`).join(', ')}.` }),
      );
      li.dataset.skill = sk.id;
      return li;
    });

    const back = el('button', { type: 'button', className: 'p-back', textContent: 'Back to settings' });
    back.dataset.view = 'settings';
    back.addEventListener('click', () => this.renderSettings());

    this.root.replaceChildren(
      el(
        'div',
        { className: 'p-card p-progress' },
        el('h1', { textContent: 'Progress' }),
        this.childrenRow(() => this.renderProgress()),
        nameFor(me).fromBadge
          ? el('p', { className: 'p-help p-name-note', textContent: `No first name we can draw: My name practises ${nameFor(me).name}. Add one in settings, under First name.` })
          : '',
        el('h2', { textContent: `${childName(me)}: places` }),
        el('table', { className: 'p-table' }, el('thead', {}, head), el('tbody', {}, ...rows)),
        el('h2', { textContent: `${childName(me)}: skills` }),
        skills.length
          ? el('ul', { className: 'p-skills' }, ...skills)
          : el('p', { className: 'p-help', textContent: 'Nothing played yet. Skills show up here after the first game.' }),
        el('p', { className: 'p-help', textContent: 'Levels go up after 4 of 5 rounds right first time, and down after 3 of 5 needed help. A change starts the next time the game opens.' }),
        back,
        this.closeButton('Back to play'),
      ),
    );
  }

  /** Take every child's drawing off the easel on the map; My pictures keeps what it has. */
  private clearEasel(): void {
    void this.deps.pictures?.forgetAll().catch(() => undefined);
  }

  /** My pictures: how many are saved, and a remove button for each (filled in when the list loads). */
  private picturesSection(): HTMLElement {
    const list = el('ul', { className: 'p-pictures' });
    const help = el('p', { className: 'p-help p-picture-count', textContent: 'Loading…' });
    // A drawing on the easel that found the list full is not in it: it has its own line and its own Remove.
    const easel = el('div', { className: 'p-easel', hidden: true });
    const section = el('section', {}, el('h2', { textContent: 'My pictures' }), help, list, easel);
    const pictures = this.deps.pictures;
    if (!pictures) {
      section.hidden = true;
      return section;
    }
    const removeButton = (id: string) => {
      const remove = el('button', { type: 'button', className: 'p-remove', textContent: 'Remove' });
      remove.dataset.picture = id;
      remove.addEventListener('click', () => {
        remove.disabled = true;
        void pictures.remove(id).catch(() => undefined).then(load);
      });
      return remove;
    };
    const nameOf = (id: string) => this.deps.progress.children.find((c) => c.id === id);
    const fillEasel = (hanging: { child: string; id: string }[]) => {
      easel.hidden = hanging.length === 0;
      easel.replaceChildren(
        el('p', { className: 'p-help', textContent: 'On the easel in the orchard, but not in the list above, because the list was full:' }),
        el(
          'ul',
          { className: 'p-pictures' },
          ...hanging.map(({ child, id }) => {
            const who = nameOf(child);
            return el('li', {}, el('span', { textContent: who ? `Drawing by ${childName(who)}` : 'Drawing' }), removeButton(id));
          }),
        ),
      );
    };
    const fill = (all: SavedPicture[]) => {
      help.textContent = `${all.length} of ${MAX_PICTURES} saved. ${all.length >= MAX_PICTURES ? 'Full: remove some to make room for new ones.' : 'Saved on this device only.'}`;
      list.replaceChildren(
        ...all.map((p, i) => {
          return el('li', {}, el('span', { textContent: `${i + 1}. ${pictureName(p)}` }), ...this.cardButtons(p), removeButton(p.id));
        }),
      );
    };
    const load = async (): Promise<void> => {
      fill(await pictures.list());
      fillEasel(await pictures.offShelf());
    };
    void load();
    return section;
  }

  /**
   * A greeting card can be printed or saved as an image: grown-ups only (this page is behind the
   * gate). The image is drawn on the device and handed to the browser's own print or download.
   */
  private cardButtons(p: SavedPicture): HTMLElement[] {
    const draw = this.deps.cardImage;
    if (!draw || p.activity !== 'writing/greeting-card') return [];
    const print = el('button', { type: 'button', className: 'p-card-print', textContent: 'Print' });
    const save = el('button', { type: 'button', className: 'p-card-save', textContent: 'Save image' });
    print.dataset.picture = p.id;
    save.dataset.picture = p.id;
    const run = (button: HTMLButtonElement, use: (url: string) => void) => {
      button.disabled = true;
      void draw(p)
        .then(use)
        .catch(() => (button.textContent = 'Not on this device'))
        .finally(() => (button.disabled = false));
    };
    print.addEventListener('click', () => run(print, printImage));
    save.addEventListener('click', () => run(save, (url) => downloadImage(url, 'card.png')));
    return [el('span', { className: 'p-row p-card-actions' }, print, save)];
  }
}

/** Print one image: only it shows on the printed page (style.css, body.p-printing). */
function printImage(url: string): void {
  const sheet = el('div', { id: 'p-print' }, el('img', { src: url, alt: 'Greeting card' }));
  document.body.append(sheet);
  document.body.classList.add('p-printing');
  const done = () => {
    document.body.classList.remove('p-printing');
    sheet.remove();
  };
  window.addEventListener('afterprint', done, { once: true });
  window.print();
  // Browsers without afterprint (or where print returns at once) still tidy up.
  setTimeout(done, 60_000);
}

/** Save an image to the device through the browser's own download. */
function downloadImage(url: string, file: string): void {
  const a = el('a', { href: url, download: file });
  document.body.append(a);
  a.click();
  a.remove();
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** What the stars and hearts mean, how each is earned and what each buys: closed until a grown-up asks (founder, 2026-12-25). */
function tokensHelp(): HTMLElement {
  const t = tokensExplained(shopBuys());
  return el(
    'details',
    { className: 'p-tokens' },
    el('summary', { textContent: 'What the stars and hearts mean' }),
    el('p', { className: 'p-help', textContent: t.stars }),
    el('p', { className: 'p-help', textContent: t.hearts }),
    el('p', { className: 'p-help', textContent: t.spend }),
  );
}

/** The Cozy Shop wallet, for grown-ups (the child only ever sees pictures, PANT-2640). */
export function walletText(hearts: number, starJar: number, owned: number): string {
  return `In the jar: ${count(hearts, 'heart', 'hearts')} and ${count(starJar, 'star', 'stars')} to spend. Cozy Shop: ${count(owned, 'thing', 'things')} bought.`;
}
