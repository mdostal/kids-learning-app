import { guideScale, paintGuide } from '../lantern/guidePortrait';
import Phaser from 'phaser';
import type { Feedback } from '../../core/activity';
import type { ActivityClosed } from '../../core/learningSession';
import { CLIP_MS, line, lineGroup, LINES } from '../../content';
import { ACTIVITY_BAR, ACTIVITY_NAME, ACTIVITY_PANEL, GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import { Palette, PaletteHex } from '../../core/palette';
import type { Mode, RoundResult } from '../../core/progress';
import { isPuzzleRound, PuzzleSitting } from '../../core/puzzleRound';
import { SittingBook, type LevelStep } from '../../core/sitting';
import { KINDS } from '../../core/skills';
import { CANNOT_LOAD, type Outcome, type Rng } from '../../core/activities/rules';
import { Tones } from '../../core/sound';
import { firstTimeTutorialsOn } from '../../core/tutorials';
import type { CueBox } from '../../core/listenCue';
import { answerAt, FIRST_LINE_MS, hintDue, Hold, HINT_LONGEST_MS, lineMs, listeningOn, opensQuestion, QUIET_MS, sayingMs, SOUND_OFF_MS, wrongHold, WrongPace, type HoldEnd, type HoldKind, type TapAt } from '../../core/listen';
import { CUE_OVER, ListenCue } from './listenCue';
import { bounce, hop, wiggle } from '../steady';
import { reducedMotion, watchReducedMotion } from '../../core/motion';
import { gameArt, gameAskLine, gameDoLine, gameNameLine, SceneKey, type ActivityKind, type StickerArt } from '../../core/worlds';
import { markState, services, type Services } from '../../services';
import { tapNudge } from '../tapNudge';
import { gameFamily } from '../../core/gameList';
import { STICKER_TEX } from '../stickers';
import { badgeTexture } from '../spotSign';
import { Tex } from '../textures';
import { FONT } from './common';
import { FOCUS } from '../../core/mirrorLayout';
import { mirror } from '../../ui/a11yMirrors';
import { TutorialOverlay, type TutorialMode } from './TutorialOverlay';
import { CountView } from './CountView';
import { ColoringView } from './ColoringView';
import { DecorateView } from './DecorateView';
import { DreidelView } from './DreidelView';
import { HanukkahColoringView } from './HanukkahColoringView';
import { LatkesView } from './LatkesView';
import { MazeView } from './MazeView';
import { MenorahView } from './MenorahView';
import { PresentsView } from './PresentsView';
import { KinaraView } from './KinaraView';
import { HarvestView } from './HarvestView';
import { PatternView } from './PatternView';
import { GingerbreadView } from './maker/GingerbreadView';
import { HanukkahWindowView } from './maker/HanukkahWindowView';
import { KwanzaaTableView } from './maker/KwanzaaTableView';
import { SnowFriendView } from './maker/SnowFriendView';
import { StickerSceneView } from './maker/StickerSceneView';
import { TrimTreeView } from './maker/TrimTreeView';
import { FindLetterView } from './letters/FindLetterView';
import { LetterWheelView } from './letters/LetterWheelView';
import { MissingLetterView } from './letters/MissingLetterView';
import { PictureWordView } from './letters/PictureWordView';
import { SpinBlocksView } from './letters/SpinBlocksView';
import { AbcTrainView } from './letters/AbcTrainView';
import { BlendItView } from './letters/BlendItView';
import { FirstSoundView } from './letters/FirstSoundView';
import { LetterPairsView } from './letters/LetterPairsView';
import { LetterTilesView } from './letters/LetterTilesView';
import { LetterDiceView } from './letters/LetterDiceView';
import { LookFindView } from './letters/LookFindView';
import { HushSongView } from './letters/HushSongView';
import { LetterSoundsView } from './letters/LetterSoundsView';
import { ReadRevealView } from './letters/ReadRevealView';
import { SlideSledView } from './letters/SlideSledView';
import { SoundBenchView } from './letters/SoundBenchView';
import { RhymeTimeView } from './letters/RhymeTimeView';
import { SyllableClapView } from './letters/SyllableClapView';
import { CompoundWordsView } from './letters/CompoundWordsView';
import { SightMemoryView } from './letters/SightMemoryView';
import { SightPopView } from './letters/SightPopView';
import { WordFamilyView } from './letters/WordFamilyView';
import { CountTapView } from './numbers/CountTapView';
import { HopView } from './numbers/HopView';
import { MatchAmountView } from './numbers/MatchAmountView';
import { MoreOrLessView } from './numbers/MoreOrLessView';
import { QuickLookView } from './numbers/QuickLookView';
import { MakeTenView } from './numbers/MakeTenView';
import { NumberLineView } from './numbers/NumberLineView';
import { MissingNumberView } from './numbers/MissingNumberView';
import { HungryFishView } from './numbers/HungryFishView';
import { OrderNumbersView } from './numbers/OrderNumbersView';
import { SkipCountView } from './numbers/SkipCountView';
import { ShapeHuntView } from './numbers/ShapeHuntView';
import { ShapeSortView } from './numbers/ShapeSortView';
import { PatternsView } from './numbers/PatternsView';
import { CoinsView } from './numbers/CoinsView';
import { ShopChangeView } from './numbers/ShopChangeView';
import { MeasureView } from './numbers/MeasureView';
import { BalanceView } from './numbers/BalanceView';
import { CalmColoringView } from './calm/CalmColoringView';
import { DotToDotView } from './calm/DotToDotView';
import { FreeDrawView } from './calm/FreeDrawView';
import { MazeTraceView } from './calm/MazeTraceView';
import { MemoryView } from './calm/MemoryView';
import { BreathingView } from './calm/BreathingView';
import { RhythmView } from './calm/RhythmView';
import { SoundMatchView } from './calm/SoundMatchView';
import { XylophoneView } from './calm/XylophoneView';
import { TenFrameView } from './numbers/TenFrameView';
import { CursiveJoinsView } from './writing/CursiveJoinsView';
import { FreeLettersView } from './writing/FreeLettersView';
import { GreetingCardView } from './writing/GreetingCardView';
import { MyNameView } from './writing/MyNameView';
import { WriteWordsView } from './writing/WriteWordsView';
import { SentenceBuilderView } from './letters/SentenceBuilderView';
import { SpellingBeeView } from './letters/SpellingBeeView';
import { LetterPartnersView } from './writing/LetterPartnersView';
import { PrintLettersView } from './writing/PrintLettersView';
import { TraceNumbersView } from './writing/TraceNumbersView';
import { TraceShapesView } from './writing/TraceShapesView';
import { WarmUpLinesView } from './writing/WarmUpLinesView';
import { colorHuntView, fireflyNumbersView, leafSortView, shellSortView, tidePoolCountView } from './WoodsShoreViews';
import { firstSoundHuntView, letterLeavesView, rhymeBasketView, scavengerListView, seasonSortView, shapeWalkView, treasureMapView } from './WalksViews';
import { JigsawView } from './calm/JigsawView';
import { BlockHouseView } from './maker/BlockHouseView';
import { MyRoomView } from './maker/MyRoomView';
import { QuiltView } from './maker/QuiltView';
import { SeasonTreeView } from './maker/SeasonTreeView';
import { cornForEachView, dreidelLettersView, geltHuntView, harvestWalkView, ornamentHuntView, wreathWalkView } from './FindsViews';

/** The name of every game, said on the way to it and written on its name plate (content/lines/games.json). */
const GAME_NAMES = new Set(lineGroup('games.name.'));
/** What every game asks, in a few words, on the plate's second line. */
const GAME_ASKS = new Set(lineGroup('games.ask.'));
/** What you do in every game, in one spoken line: said when the name plate is tapped (content/lines/games.json). */
const GAME_DOS = new Set(lineGroup('games.do.'));

/**
 * The "All done!" banner that drops over the name plate when a game ends (ActivityScene.allDone),
 * the little stars that pop over the panel with it, how long the finish sound gets before the
 * closing words start (Tones.allDone lasts a little longer; its last note rings under the voice),
 * and the longest the closing words wait for a view's last word to end.
 */
const ALL_DONE = { width: 430, height: 78, border: 6, font: 42, stars: 14, soundMs: 400, lastWordMs: 4000 } as const;

/** Game event: an activity was played to the end. The world gives the star. */
export const ACTIVITY_DONE = 'activity-done';
/** Game event: an activity closed (either completed or exited early), carrying telemetry for Adaptive Learning Mode. */
export const ACTIVITY_CLOSED = 'activity-closed';

export type { ActivityClosed };

export interface ActivityLaunch {
  worldId: string;
  activityId: string;
  kind: ActivityKind;
  /** Set when the child just switched Easy / Hard (the panel restarts in the new mode). */
  switched?: boolean;
  /** How many times this game has been opened again because it could not load (cannotLoad); unset on a first opening. */
  reload?: number;
  /** The scene that opened the panel and resumes when it closes (the hub's corner; default the world). */
  from?: SceneKey;
  /** Opened from a hub with no cloud button in its top bar (the lantern home map): the name plate keeps its usual place. */
  noCloud?: boolean;
  /** The picture on the name plate, for a game with no spot in a world (default: the sticker its spot gives). */
  art?: StickerArt;
  /** Set when launched from the Adaptive Learning Trail so rewards & return flow cleanly back to the Trail. */
  fromTrail?: boolean;
}

export interface ActivityDone {
  worldId: string;
  activityId: string;
}

/** One activity's play, drawn inside the panel. */
export interface ActivityView {
  /** What the guide says to start (and again when the guide button is tapped). */
  intro(): string[];
  /**
   * Views that talk in steps (Hanukkah) start here instead of through intro():
   * the panel calls it once, after the Easy / Hard line when the mode was just switched.
   */
  start?(): void;
  /** Called every frame while the panel is open. */
  update?(deltaMs: number): void;
}

/** The line being said, as the wait needs it. */
type SaidNow = { text: string; audio?: string };
/** Where the speaker picture sits when a question is only a sound and the sound is off: at the guide's shoulder. */
const SPEAKER_AT = { x: ACTIVITY_BAR.guide.x + 50, y: ACTIVITY_BAR.guide.y - 42 } as const;

/** A line waiting to be followed by a step, and a timer that runs the step anyway if the voice never reports the end. */
interface ThenChain {
  id: string;
  run: () => void;
  timer: Phaser.Time.TimerEvent;
}

const VIEWS: Record<ActivityKind, (scene: ActivityScene) => ActivityView> = {
  decorate: (s) => new DecorateView(s),
  count: (s) => new CountView(s),
  presents: (s) => new PresentsView(s),
  maze: (s) => new MazeView(s),
  coloring: (s) => new ColoringView(s),
  kinara: (s) => new KinaraView(s),
  harvest: (s) => new HarvestView(s),
  pattern: (s) => new PatternView(s),
  menorah: (s) => new MenorahView(s),
  dreidel: (s) => new DreidelView(s),
  latkes: (s) => new LatkesView(s),
  'hanukkah-coloring': (s) => new HanukkahColoringView(s),
  'find-letter': (s) => new FindLetterView(s),
  'spin-blocks': (s) => new SpinBlocksView(s),
  'letter-wheel': (s) => new LetterWheelView(s),
  'picture-word': (s) => new PictureWordView(s),
  'missing-letter': (s) => new MissingLetterView(s),
  'holiday-words': (s) => new SpinBlocksView(s, 'holiday'),
  'big-blocks': (s) => new SpinBlocksView(s, 'big'),
  'word-family': (s) => new WordFamilyView(s),
  'sight-pop': (s) => new SightPopView(s),
  'sight-memory': (s) => new SightMemoryView(s),
  'compound-words': (s) => new CompoundWordsView(s),
  'letter-pairs': (s) => new LetterPairsView(s),
  'letter-tiles': (s) => new LetterTilesView(s),
  'letter-dice': (s) => new LetterDiceView(s),
  'look-find': (s) => new LookFindView(s),
  'hush-song': (s) => new HushSongView(s),
  'letter-sounds': (s) => new LetterSoundsView(s),
  'first-sound': (s) => new FirstSoundView(s),
  'abc-train': (s) => new AbcTrainView(s),
  'rhyme-time': (s) => new RhymeTimeView(s),
  'syllable-clap': (s) => new SyllableClapView(s),
  'blend-it': (s) => new BlendItView(s),
  // Reading Cabin (PANT-2636).
  'sound-bench': (s) => new SoundBenchView(s),
  'sound-bee': (s) => new LetterSoundsView(s, 'sound-bee'),
  'slide-sled': (s) => new SlideSledView(s),
  'read-reveal': (s) => new ReadRevealView(s),
  'ornament-hunt': ornamentHuntView,
  'wreath-walk': wreathWalkView,
  'gelt-hunt': geltHuntView,
  'dreidel-letters': dreidelLettersView,
  'harvest-walk': harvestWalkView,
  'corn-for-each': cornForEachView,
  'trim-tree': (s) => new TrimTreeView(s),
  gingerbread: (s) => new GingerbreadView(s),
  'hanukkah-window': (s) => new HanukkahWindowView(s),
  'kwanzaa-table': (s) => new KwanzaaTableView(s),
  'snow-friend': (s) => new SnowFriendView(s),
  'sticker-scene': (s) => new StickerSceneView(s),
  'count-tap': (s) => new CountTapView(s),
  'match-amount': (s) => new MatchAmountView(s),
  'ten-frame': (s) => new TenFrameView(s),
  'hop-in': (s) => new HopView(s, 'add'),
  'fly-away': (s) => new HopView(s, 'take'),
  'more-or-less': (s) => new MoreOrLessView(s),
  'quick-look': (s) => new QuickLookView(s),
  'make-ten': (s) => new MakeTenView(s),
  'number-line': (s) => new NumberLineView(s),
  'missing-number': (s) => new MissingNumberView(s),
  'hungry-fish': (s) => new HungryFishView(s),
  'order-numbers': (s) => new OrderNumbersView(s),
  'skip-count': (s) => new SkipCountView(s),
  'shape-hunt': (s) => new ShapeHuntView(s),
  'shape-sort': (s) => new ShapeSortView(s),
  patterns: (s) => new PatternsView(s),
  coins: (s) => new CoinsView(s),
  'shop-change': (s) => new ShopChangeView(s),
  measure: (s) => new MeasureView(s),
  balance: (s) => new BalanceView(s),
  'calm-coloring': (s) => new CalmColoringView(s),
  'free-draw': (s) => new FreeDrawView(s),
  'calm-maze': (s) => new MazeTraceView(s),
  'dot-to-dot': (s) => new DotToDotView(s),
  memory: (s) => new MemoryView(s),
  xylophone: (s) => new XylophoneView(s),
  'sound-match': (s) => new SoundMatchView(s),
  rhythm: (s) => new RhythmView(s),
  breathing: (s) => new BreathingView(s),
  'warm-up-lines': (s) => new WarmUpLinesView(s),
  'trace-shapes': (s) => new TraceShapesView(s),
  'print-upper-lines': (s) => new PrintLettersView(s, 'print-upper-lines'),
  'print-upper-slants': (s) => new PrintLettersView(s, 'print-upper-slants'),
  'print-upper-curves': (s) => new PrintLettersView(s, 'print-upper-curves'),
  'print-lower-c': (s) => new PrintLettersView(s, 'print-lower-c'),
  'print-lower-down': (s) => new PrintLettersView(s, 'print-lower-down'),
  'print-lower-humps': (s) => new PrintLettersView(s, 'print-lower-humps'),
  'print-lower-rest': (s) => new PrintLettersView(s, 'print-lower-rest'),
  'letter-partners': (s) => new LetterPartnersView(s),
  'free-letters': (s) => new FreeLettersView(s),
  'cursive-warm-up': (s) => new WarmUpLinesView(s, 'cursive-warm-up'),
  'cursive-lower-1': (s) => new PrintLettersView(s, 'cursive-lower-1'),
  'cursive-lower-2': (s) => new PrintLettersView(s, 'cursive-lower-2'),
  'cursive-upper': (s) => new PrintLettersView(s, 'cursive-upper'),
  'cursive-joins': (s) => new CursiveJoinsView(s),
  'trace-numbers': (s) => new TraceNumbersView(s),
  'firefly-numbers': fireflyNumbersView,
  'leaf-sort': leafSortView,
  'shell-sort': shellSortView,
  'tide-pool-count': tidePoolCountView,
  'letter-leaves': letterLeavesView,
  'shape-walk': shapeWalkView,
  'rhyme-basket': rhymeBasketView,
  'first-sound-hunt': firstSoundHuntView,
  'scavenger-list': scavengerListView,
  'season-sort': seasonSortView,
  'treasure-map': treasureMapView,
  'color-hunt': colorHuntView,
  'build-house': (s) => new BlockHouseView(s),
  'my-room': (s) => new MyRoomView(s),
  'pattern-quilt': (s) => new QuiltView(s),
  'season-tree': (s) => new SeasonTreeView(s),
  jigsaw: (s) => new JigsawView(s),
  'sentence-builder': (s) => new SentenceBuilderView(s),
  'spelling-bee': (s) => new SpellingBeeView(s),
  'write-words': (s) => new WriteWordsView(s),
  'my-name': (s) => new MyNameView(s),
  'greeting-card': (s) => new GreetingCardView(s),
};

/**
 * The activity panel. It opens over the world (which pauses), runs one
 * activity view, and handles what every activity shares: spoken instructions
 * with a replay button, Easy / Hard, a gentle hint on a wrong answer (then the
 * answer glows), and the star at the end. Closing it early is always fine.
 */
export class ActivityScene extends Phaser.Scene {
  svc!: Services;
  launch!: ActivityLaunch;
  /** Rounds are random in play; the rule tests use a seeded generator. */
  readonly rng: Rng = Math.random;
  /** True while something animates (a round change, the ending); taps wait. */
  locked = false;
  private view!: ActivityView;
  private chain = 0;
  /** What the guide button repeats, for views that set it (instruct); otherwise the view's intro. */
  private instruction: string | null = null;
  /** What is being asked right now (which letter, which number), said after the instruction when the guide is tapped. */
  private ask: readonly string[] = [];
  private askAlone = false;
  /**
   * This round's question in its short form, where it is not what the guide button repeats (setQuestion):
   * a game whose opening line holds the question says "How many dots?" when that opening is cut short.
   */
  private question: readonly string[] = [];
  /** How the view plays this round's question again, where the question is a sound it makes itself (hearSound). */
  private soundAsk: (() => void) | null = null;
  /** The question inside the opening, for a view that names none (create). */
  private openingAsk: readonly string[] = [];
  /** Steps waiting for the opening to have been said (afterOpening). */
  private openingThen: (() => void)[] = [];
  private then: ThenChain | null = null;
  private finished = false;
  /** When the "all done" cue came up, on the scene's clock (null: not yet). */
  private cuedAt: number | null = null;
  /** How many lines have begun in this panel, and how many had when the cue came up: a line begun since is the view's last word. */
  private linesBegun = 0;
  private linesAtCue = 0;
  /** The level this opening plays at (0-based; the child's skill record, docs/plan/activities.md section 3). */
  level = 0;
  /**
   * What this sitting writes to the child's record: how each round went and the count of wrong tries
   * behind it (src/core/sitting.ts). A new one with every opening.
   */
  private book!: SittingBook;
  private tutorial: TutorialOverlay | null = null;
  private startedAtMs = 0;
  /**
   * Taps on the game wait while the guide says something the child has to hear first (src/core/listen.ts).
   * `kind`: the game's opening, a round's question, the hint after a wrong try, or a view's own sounds.
   * `skip`: a later sitting's opening, which a tap may cut short. `later`: the hint, said once the
   * growth after a hasty wrong tap is over.
   */
  private hold: { rule: Hold; kind: HoldKind; skip: boolean; from: number; look?: boolean; later?: { at: number; run: () => void } } | null = null;
  /** The panel's own clock for the waits (ms played since it opened): it stops with the scene, as its timers do. */
  private clockMs = 0;
  /**
   * When a question was last heard out and taps opened, on that clock (null: none yet). A wrong tap
   * soon after is hasty. The end of any other wait (a card's word, a hint) does not move it.
   */
  private openedAt: number | null = null;
  /** When the line being said began, on the wall clock: a clip plays on through a slow frame, the panel's clock does not. */
  private lineFromWall = 0;
  /** The growing wait after wrong tries, for the question being asked. */
  private readonly pace = new WrongPace();
  /** This child has not yet heard this game's opening to the end: it cannot be cut short. */
  private firstHearing = false;
  /** The opening's lines when the panel says them itself (null: the view speaks for itself, `start`). */
  private openingIds: readonly string[] | null = null;
  /** The opening's lines were all said to the end. */
  private openingDone = false;
  /** A bar button cut into the opening (the name plate, "?"): that is not a hearing. */
  private openingCut = false;
  /** What is asked now can only be heard: nothing on screen shows it (askByEar). */
  private byEar = false;
  private speakerMark?: Phaser.GameObjects.Image;
  private slowDowns = 0;
  private cuts = 0;
  /** Lies over the game while taps wait: it takes the tap, so nothing under it does. The bar's own buttons stay free. */
  private shield?: Phaser.GameObjects.Zone;
  /**
   * Fingers that went down on the shield and have not lifted yet. The shield stays up for each of
   * them when the wait ends: the lift of a finger that was resting through the wait belongs to the
   * wait, and must not land on the answer under it.
   */
  private readonly resting = new Set<Phaser.Input.Pointer>();
  private heldTaps = 0;
  /** The listening cue (src/core/listenCue.ts): the curtains over the answers while taps wait, and "your turn" when they open. */
  private cue: ListenCue | null = null;
  /** A game of finding pairs: only its opening and its own look-help hold a tap (`findsPairs`). */
  private pairGame = false;
  /** The name plate's box, one of the places the shield leaves free. */
  private plateBox = new Phaser.Geom.Rectangle(0, 0, 0, 0);
  /** A view's own help buttons, which the shield leaves free as it does the bar's (keepFree). */
  private freeSpots: Phaser.Geom.Rectangle[] = [];
  /** The same spots as the listening cue reads them (by their middle): one list, so the cue can ask every frame. */
  private freeBoxes: CueBox[] = [];
  /** The game could not load and is about to open again (cannotLoad): the wait that ends now opens nothing. */
  private broken = false;
  /**
   * For a game whose round is the whole thing made (a jigsaw, a maze, a quilt, a page, the tree):
   * the count of this sitting, which gives the book its one round when the game is done
   * (src/core/puzzleRound.ts). Null for every other game.
   */
  private puzzle: PuzzleSitting | null = null;

  constructor() {
    super(SceneKey.Activity);
  }

  /** How many levels this activity has. */
  get levels(): number {
    return KINDS[this.launch.kind].levels;
  }

  /**
   * Play is the child's chosen way, at whatever level they are on. Otherwise
   * Easy at the lowest level, Hard at the highest; in between, the child's
   * default. Activities without level tables play their Easy or Hard rules by this.
   */
  get mode(): Mode {
    if (this.svc?.progress.mode === 'play') return 'play';
    if (this.level <= 0) return 'easy';
    if (this.level >= this.levels - 1) return 'hard';
    return this.svc.progress.mode;
  }

  init(data: ActivityLaunch): void {
    this.launch = data;
    this.locked = false;
    this.instruction = null;
    this.ask = [];
    this.askAlone = false;
    this.question = [];
    this.openingAsk = [];
    this.soundAsk = null;
    this.openingThen = [];
    this.then = null;
    this.finished = false;
    this.cuedAt = null;
    this.linesBegun = 0;
    this.linesAtCue = 0;
    this.tutorial = null;
    this.startedAtMs = Date.now();
    this.puzzle = isPuzzleRound(data.kind) ? new PuzzleSitting() : null;
    // The record is reached when a round is saved, not now: the services arrive in create.
    this.book = new SittingBook((result) => this.svc.progress.recordRound(data.worldId, data.activityId, data.kind, result), this.puzzle !== null);
    this.hold = null;
    this.clockMs = 0;
    this.openedAt = null;
    this.pace.newQuestion();
    this.firstHearing = false;
    this.openingIds = null;
    this.openingDone = false;
    this.openingCut = false;
    this.byEar = false;
    this.speakerMark = undefined;
    this.slowDowns = 0;
    this.cuts = 0;
    this.shield = undefined;
    this.resting.clear();
    this.lineFromWall = 0;
    this.heldTaps = 0;
    this.cue = null;
    this.pairGame = false;
    this.voiceBusy = null;
    this.freeSpots = [];
    this.freeBoxes = [];
    this.broken = false;
  }

  create(): void {
    this.svc = services(this);
    paintGuide(this);
    this.level = this.svc.progress.levelOf(this.launch.worldId, this.launch.activityId, this.launch.kind);
    // Dim the world and catch every tap so nothing reaches it.
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.4).setOrigin(0).setInteractive();
    const p = ACTIVITY_PANEL;
    const panel = this.add.graphics();
    panel.fillStyle(Palette.wood, 1).fillRoundedRect(p.x - 12, p.y - 12, p.width + 24, p.height + 24, 44);
    panel.fillStyle(Palette.cream, 1).fillRoundedRect(p.x, p.y, p.width, p.height, 34);
    this.addBar();
    this.addNamePlate();
    this.addHelpButton();

    this.addShield();
    // The cue asks every frame: the device's reduced-motion setting is read once and kept by its change event.
    const motion = watchReducedMotion();
    this.cue = new ListenCue(this, {
      still: () => this.svc.progress.child.calm || motion.reduced,
      play: (tones) => void this.svc.sound.play(tones),
      speaking: () => this.svc.lines.speaking !== null,
      leftMs: () => this.hold?.rule.expectedLeftMs(this.clockMs) ?? 0,
      cardUp: () => this.tutorial !== null,
      free: () => this.freeBoxes,
      shieldUp: () => !!this.shield?.input?.enabled,
    });
    // The first time this child opens this game its opening is heard to the end; after that a tap may cut it short.
    this.firstHearing = !this.svc.progress.hasHeardGame(this.launch.kind);
    markState('firstHearing', this.firstHearing ? 'yes' : 'no');
    markState('heard', '');
    markState('recorded', 'yes');
    markState('speaker', 'none');
    markState('slowDown', 0);
    markState('openingCut', 0);
    // Before anything is said: a chain says its next line from inside this same event, and the wait
    // has to hear "line one ended" before "line two began", not after.
    const off = this.svc.lines.onSpeak((spoken, speaking) => {
      if (speaking) this.linesBegun++;
      if (!speaking && this.then?.id === spoken.id) this.flushThen();
      this.heard(speaking ? spoken : null);
    });
    this.view = VIEWS[this.launch.kind](this);
    const modeLine = this.mode === 'play' ? line('activity.mode.play') : this.mode === 'easy' ? line('activity.mode.easy') : line('activity.mode.hard');
    const start = this.view.start?.bind(this.view);
    // The opening is heard out before the game takes a tap (src/core/listen.ts).
    if (start) {
      if (this.launch.switched) this.sayThen(modeLine, start);
      else start();
      // The view speaks for itself: the wait follows its lines as they begin.
      this.beginHold('opening', FIRST_LINE_MS);
    } else {
      const intro = this.view.intro();
      // Where the view names no question of its own, the opening's is what follows its first line
      // ("Find the letter", "B"), or the game's short question when the opening is one line.
      this.openingAsk = intro.length > 1 ? intro.slice(1) : [this.shortAsk];
      // Opened again because it could not load (cannotLoad): the opening began the first time, and it is not said again.
      if (!this.launch.reload) this.sayOpening(this.launch.switched ? [modeLine, ...intro] : intro);
    }
    // The sound came back on while a question that is only a sound was waiting: it is asked now.
    const offMute = this.svc.sound.onMuteChange((muted) => {
      if (muted || !this.speakerMark) return;
      this.hideSpeaker();
      if (this.finished) return;
      const q = this.questionNow();
      if (this.soundAsk) this.soundAsk();
      else if (q.length) this.hear(q);
      else if (this.openingIds) this.sayOpening(this.openingIds);
    });

    markState('activity', `${this.launch.kind}:play`);
    markState('mode', this.mode);
    markState('level', String(this.level + 1));
    markState('hint', 'none');
    markState('tutorial', 'none');
    markState('heldTaps', 0);
    markState('cannotLoad', 'none');
    // Show the animated sample tutorial once on a child's first open of each game.
    if (!this.launch.switched && firstTimeTutorialsOn() && !this.svc.progress.hasSeenTutorial(this.launch.kind)) {
      this.svc.progress.markTutorialSeen(this.launch.kind);
      this.openTutorial('auto');
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.clearTarget();
      this.chain++;
      off();
      offMute();
      this.then?.timer.remove();
      this.then = null;
      // The scene's things (the shield among them) are already gone by now: only the wait is dropped.
      this.hold = null;
      this.shield = undefined;
      this.resting.clear();
      this.speakerMark = undefined;
      this.cue?.destroy();
      this.cue = null;
      motion.stop();
      markState('listen', 'none');
      markState('speaker', 'none');
      markState('activity', 'none');
      markState('allDone', '');
      markState('game', 'none');
      markState('gameName', '');
      markState('gamePicture', 'none');
      markState('gameAsk', '');
      this.tutorial?.dismiss();
      this.tutorial = null;
      markState('tutorial', 'none');
      markState('target', '');
    });
  }

  /**
   * The game's picture and name on the panel's top edge, so a child or a
   * grown-up looking on can tell which game this is. The guide says the name
   * on the way to the game (WorldScene); the first thing said here stays the
   * instruction, so a quick tap never cuts it off.
   */
  private addNamePlate(): void {
    const n = ACTIVITY_NAME;
    const id = gameNameLine(this.launch.kind);
    const askId = gameAskLine(this.launch.kind);
    const doId = gameDoLine(this.launch.kind);
    if (!GAME_NAMES.has(id) || !GAME_ASKS.has(askId) || !GAME_DOS.has(doId)) throw new Error(`No name, ask or "what you do" for the game "${this.launch.kind}" (content/lines/games.json)`);
    const art = this.launch.art ?? gameArt(this.launch.worldId, this.launch.activityId);
    const centre = this.launch.from === SceneKey.Hub && !this.launch.noCloud ? n.hubX : n.x;
    const name = this.add
      .text(0, n.y + n.nameDy, LINES.get(id)!.text.replace(/\.$/, ''), { fontFamily: FONT, fontSize: `${n.font}px`, fontStyle: 'bold', color: PaletteHex.ink })
      .setOrigin(0, 0.5)
      .setDepth(2)
      .setName('game-name');
    // What the game asks, in a few words: for a grown-up looking on, and for a child who is starting to read.
    const ask = this.add
      .text(0, n.y + n.askDy, LINES.get(askId)!.text, { fontFamily: FONT, fontSize: `${n.askFont}px`, color: PaletteHex.ink })
      .setOrigin(0, 0.5)
      .setDepth(2)
      .setAlpha(0.8)
      .setName('game-ask');
    const picture = art ? this.add.image(0, n.y, STICKER_TEX[art]).setDepth(2).setName('game-picture') : null;
    picture?.setScale(Math.min(n.art / picture.width, n.art / picture.height));
    const gap = picture ? n.art + 12 : 0;
    // A long line in a wide font is drawn a little smaller, so the plate never reaches the top bar's buttons.
    const room = n.maxWidth - gap - 44;
    for (const t of [name, ask]) if (t.width > room) t.setScale(room / t.width);
    const width = Math.min(n.maxWidth, gap + Math.max(name.displayWidth, ask.displayWidth) + 44);
    const left = centre - width / 2;
    const plate = this.add.graphics().setDepth(1);
    plate.fillStyle(Palette.wood, 1).fillRoundedRect(left - n.border, n.y - n.height / 2 - n.border, width + 2 * n.border, n.height + 2 * n.border, 30);
    plate.fillStyle(Palette.cream, 1).fillRoundedRect(left, n.y - n.height / 2, width, n.height, 24);
    picture?.setX(left + 22 + n.art / 2);
    // The game kind's badge at the picture's corner, as on the game's sign (playtest Epic 2, C7).
    const family = gameFamily(this.launch.kind);
    if (picture) this.add.image(picture.x - n.art / 2 + 4, n.y + n.art / 2 - 6, badgeTexture(this, family, n.badge)).setDepth(3).setName('game-badge');
    name.setX(left + 22 + gap);
    ask.setX(left + 22 + gap);
    // Tap the plate to hear what you do in this game (a grown-up can ask too).
    this.plateBox.setTo(centre - width / 2 - n.border, n.y - n.height / 2 - n.border, width + 2 * n.border, n.height + 2 * n.border);
    const plateZone = this.add
      .zone(centre, n.y, width + 2 * n.border, n.height + 2 * n.border)
      .setName('game-plate')
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        this.barCut();
        this.say(doId);
      });
    mirror(this, plateZone, { label: `${name.text}: what to do`, order: FOCUS.sheet });
    markState('game', this.launch.kind);
    markState('gameName', name.text);
    markState('gamePicture', art ?? 'none');
    markState('gameKind', family.kind);
    markState('gameAsk', ask.text);
  }

  /** Round "?" button beside the name plate: replays the animated tutorial anytime. */
  private addHelpButton(): void {
    const at = ACTIVITY_BAR.help;
    const g = this.add.graphics().setDepth(3).setName('activity-help-mark');
    g.fillStyle(Palette.sun, 1).fillCircle(at.x, at.y, 34);
    g.lineStyle(5, Palette.wood, 1).strokeCircle(at.x, at.y, 34);
    this.add
      .text(at.x, at.y + 1, '?', { fontFamily: FONT, fontSize: '38px', fontStyle: 'bold', color: PaletteHex.ink })
      .setOrigin(0.5)
      .setDepth(4)
      .setName('activity-help-glyph');
    const zone = this.add
      .zone(at.x, at.y, 76, 76)
      .setDepth(5)
      .setName('activity-help')
      .setInteractive({ useHandCursor: true });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      this.svc.sound.play(Tones.tap);
      this.barCut();
      this.say(gameDoLine(this.launch.kind));
      this.openTutorial('replay');
    });
    mirror(this, zone, { label: 'Show me how', order: FOCUS.sheet + 1 });
  }

  /** Open the animated "how to play" card: 'auto' on a game's first open, 'replay' from the "?" button. */
  openTutorial(mode: TutorialMode): void {
    this.tutorial?.dismiss();
    this.tutorial = new TutorialOverlay(this, this.launch.kind, mode, {
      calm: this.svc.progress.child.calm,
      level: this.level,
      playTone: (tone) => this.svc.sound.play(tone),
      // A first hearing: "Let's play!" and a tap beside the card wait until the voice has finished.
      mayClose: () => !(this.firstHearing && this.hold?.kind === 'opening'),
      onWait: () => {
        markState('heldTaps', ++this.heldTaps);
        this.svc.sound.play(Tones.tap);
      },
      leaveAt: (x, y) => {
        const at = ACTIVITY_BAR.close;
        if (Math.hypot(x - at.x, y - at.y) > 56) return false;
        this.leave();
        return true;
      },
      onDismiss: () => {
        this.tutorial = null;
      },
    });
  }

  /** Guide (replay), Easy and Hard (pictures: one star, three stars), close. */
  private addBar(): void {
    const b = ACTIVITY_BAR;
    const guide = this.add.image(b.guide.x, b.guide.y, Tex.Guide).setScale(0.55 * guideScale(this)).setName('activity-guide');
    guide.setInteractive({ useHandCursor: true }); // 77x94 shown
    guide.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      hop(this, guide, 14);
      if (this.voiceBusy?.()) {
        this.svc.sound.play(Tones.tap);
        return;
      }
      // A first hearing: the whole opening again, from the start.
      if (this.firstHearing && this.hold?.kind === 'opening' && this.openingIds) return this.sayOpening(this.openingIds);
      // Anything else the guide says now is said in place of the opening (a view that speaks for itself): not a hearing of it.
      this.barCut();
      const again = [...(this.instruction && !this.askAlone ? [this.instruction] : []), ...this.ask];
      if (again.length === 1) this.say(again[0]);
      else this.sayChain(again.length ? again : this.view.intro());
    });
    mirror(this, guide, { label: 'Say it again', order: FOCUS.sheet + 2 });

    // A game with one level has nothing to choose between Easy and Hard. Play is always there: every engine defines it.
    const choice = this.levels > 1;
    markState('modeButtons', 'shown');
    markState('levelButtons', choice ? 'shown' : 'hidden');
    const buttons = choice ? (['easy', 'hard', 'play'] as const) : (['play'] as const);
    const playing = this.svc.progress.mode === 'play';
    for (const mode of buttons) {
      const at = b[mode];
      const on = mode === 'play' ? playing : !playing && (mode === 'easy' ? this.level === 0 : this.level === this.levels - 1);
      const g = this.add.graphics().setName(`mode-${mode}-mark`);
      g.fillStyle(on ? Palette.white : Palette.cream, 1).fillCircle(at.x, at.y, 42);
      g.lineStyle(6, on ? Palette.sunDark : Palette.snowShade, 1).strokeCircle(at.x, at.y, 42);
      const stars: Phaser.GameObjects.Image[] = [];
      if (mode === 'play') this.drawPlayMark(at.x, at.y, on);
      else {
        const spots = mode === 'easy' ? [[0, 0]] : [[-18, 10], [18, 10], [0, -14]];
        for (const [dx, dy] of spots)
          stars.push(
            this.add
              .image(at.x + dx, at.y + dy, Tex.Star)
              .setScale(mode === 'easy' ? 0.42 : 0.26)
              .setAlpha(on ? 1 : 0.5),
          );
      }
      const zone = this.add.zone(at.x, at.y, 88, 88).setName(`mode-${mode}`).setInteractive({ useHandCursor: true });
      zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        // The way already picked: the button still answers (the tap sweep found it silent in every game, t-017).
        if (on) return tapNudge(this, stars.length ? stars : zone, zone.name);
        this.svc.sound.play(Tones.tap);
        const { worldId, activityId, kind } = this.launch;
        if (mode === 'play') this.svc.progress.setMode('play');
        else {
          // Easy goes to the lowest level and Hard to the highest; new activities follow the pick too.
          this.svc.progress.setLevel(worldId, activityId, kind, mode === 'easy' ? 0 : this.levels - 1);
          this.svc.progress.setMode(mode);
        }
        this.scene.restart({ ...this.launch, switched: true });
      });
      mirror(this, zone, { label: mode === 'easy' ? 'Easy' : mode === 'hard' ? 'Hard' : 'Just play', order: FOCUS.sheet + 3, pressed: () => on });
    }

    const allowsClose = this.svc.areaLock.allowsActivityClose();
    markState('activityClose', allowsClose ? 'shown' : 'hidden');
    if (allowsClose) {
      const close = this.add.image(b.close.x, b.close.y, Tex.Close).setName('activity-close').setInteractive({ useHandCursor: true }); // 88x88
      close.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.leave());
      mirror(this, close, { label: 'Close the game', order: FOCUS.back });
    }
  }

  /** The X: leave the game. */
  private leave(): void {
    this.svc.sound.play(Tones.tap);
    this.svc.lines.stop();
    // Once the game has said "all done" the star is earned, even if the child closes before the last words.
    if (this.cuedAt !== null) this.endRound();
    this.closePanel(this.cuedAt !== null);
  }

  /** A kite: Play's own picture, not a count of stars. */
  private drawPlayMark(x: number, y: number, on: boolean): void {
    const g = this.add.graphics().setName('mode-play-picture');
    const ink = on ? Palette.sunDark : Palette.snowShade;
    g.fillStyle(Palette.coral, on ? 1 : 0.55);
    g.fillTriangle(x, y - 16, x - 16, y + 2, x + 16, y + 2);
    g.fillStyle(Palette.sky, on ? 1 : 0.55);
    g.fillTriangle(x, y + 18, x - 16, y + 2, x + 16, y + 2);
    g.lineStyle(4, ink, 1);
    g.strokeTriangle(x, y - 16, x - 16, y + 2, x + 16, y + 2);
    g.strokeTriangle(x, y + 18, x - 16, y + 2, x + 16, y + 2);
    g.lineStyle(3, ink, 1);
    g.lineBetween(x, y + 18, x - 8, y + 28);
    g.lineBetween(x, y + 18, x + 8, y + 28);
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    this.view?.update?.(delta);
    this.tickHold();
    if (this.resting.size) this.lowerShield();
    this.cue?.update(delta);
  }

  // Listening first (src/core/listen.ts) ---------------------------------------------------

  /** True while taps on the game wait for the guide to finish. */
  get listening(): boolean {
    return this.hold !== null;
  }

  /**
   * After a wrong try in a view that answers it itself: the next tap waits while its sound or hint is
   * heard, HINT_LONGEST_MS at most.
   */
  holdAfterWrong(): void {
    this.beginHold('wrong', HINT_LONGEST_MS, { fixedCap: true });
  }

  /**
   * This game is one of finding pairs (memory match, word memory, sound memory; src/core/activities/pairs.ts,
   * backlog t-118). A press there is looking, not answering. Its opening is held the way every game
   * holds it (the first hearing to its end; in a later sitting the first tap cuts the explanation
   * short and is not a turn), and taps wait during the game's own look-help (`holdLook`). Nothing
   * else holds a tap: not a miss, not a pair, not a card's word, not "A match!", and nothing after a
   * cut: the wait ends with the tap that cut the opening (`cutOpening`), whoever said it, so the
   * very next tap turns a card. A view says so as it is made.
   */
  findsPairs(): void {
    this.pairGame = true;
  }

  /**
   * The look-help of a pair game: taps wait while every face-down card shows, whatever is said
   * meanwhile, until the view ends it (`endLook`), or `capMs` at the latest. A tap in that time gets
   * the listening cue (the guide bobs), as in every wait.
   */
  holdLook(capMs: number): void {
    this.beginHold('other', capMs, { floorMs: capMs, fixedCap: true, look: true });
  }

  /** The look-help is over: the cards have turned back, and taps go through again. */
  endLook(): void {
    if (this.hold?.look) this.endListen();
  }

  /**
   * A view's own queue of sounds is being said (SlideVoice): the guide's "say it again" would cut the
   * sound in the middle and could end the wait before the word, so until the queue is done the guide
   * only bobs.
   */
  voiceBusy: (() => boolean) | null = null;

  /**
   * The longest a wait for these lines lasts: what they take to say, from the real length of each
   * clip (a generous guess for a line the device speaks), and a margin.
   */
  sayingTimeOf(ids: readonly string[]): number {
    return sayingMs(
      ids.map((id) => this.svc.lines.get(id)),
      CLIP_MS,
    );
  }

  /**
   * What is asked from now on can only be heard: nothing on screen shows it (a letter's sound, a word
   * to spell). With the sound off such a question cannot be asked, so the game shows the speaker
   * picture and the sitting is not written to her record. A view says so before it asks.
   */
  askByEar(on = true): void {
    this.byEar = on;
  }

  /** Whether a point is on one of the bar's own buttons: say it again, the way of playing, "?", the name plate, close. */
  onBar(x: number, y: number): boolean {
    const b = ACTIVITY_BAR;
    const near = (at: { x: number; y: number }, r: number) => Math.hypot(x - at.x, y - at.y) <= r;
    return near(b.guide, 62) || near(b.easy, 50) || near(b.hard, 50) || near(b.play, 50) || near(b.close, 56) || near(b.help, 44) || this.plateBox.contains(x, y);
  }

  /**
   * A view's own help button (the jigsaw's finished picture): free like "say it again", while the
   * guide talks and in the wait after a wrong try. Only for help that changes nothing in the game,
   * is never a try, and says nothing (so it cannot cut the line being said).
   */
  keepFree(x: number, y: number, width: number, height: number): void {
    this.freeSpots.push(new Phaser.Geom.Rectangle(x - width / 2, y - height / 2, width, height));
    this.freeBoxes.push({ x, y, w: width, h: height });
  }

  /** True while the "how to play" card is up. */
  get howToUp(): boolean {
    return this.tutorial !== null;
  }

  /**
   * A game that could not make what it needs (the jigsaw's picture, read back empty with the
   * screen's GPU gone): back to where she came from, as the X would take her, with nothing earned
   * and nothing saved. Never a panel that waits for ever. Locked to this one game, it opens again
   * by itself, CANNOT_LOAD.reopens times at most and CANNOT_LOAD.waitMs apart, with the opening
   * line not said again; if it still cannot load, the panel closes as after the X and she is in the
   * game's room, where its sign opens it again.
   */
  cannotLoad(): void {
    if (this.finished) return;
    markState('cannotLoad', this.launch.kind);
    // Nothing opens: the wait that ends with the voice gets no "your turn" (the game is about to open again).
    this.broken = true;
    this.cue?.over();
    this.svc.lines.stop();
    const reloads = this.launch.reload ?? 0;
    if (this.svc.areaLock.allowsActivityClose() || reloads >= CANNOT_LOAD.reopens) this.closePanel(false);
    else this.time.delayedCall(CANNOT_LOAD.waitMs, () => this.scene.restart({ ...this.launch, switched: false, reload: reloads + 1 }));
  }

  /**
   * A press a game ignores on purpose still answers (a child never taps and gets nothing back):
   * the soft sound, and the guide bobs. It counts for nothing: no try, no hint. The listening
   * sheet gives it for a tap that waits; a view gives it for its own (the jigsaw: another piece
   * while one is held).
   */
  ignoredPress(): void {
    markState('heldTaps', ++this.heldTaps);
    const guide = this.children.getByName('activity-guide') as Phaser.GameObjects.Image | null;
    if (guide) tapNudge(this, guide, 'listen');
    else this.svc.sound.play(Tones.tap);
  }

  /**
   * The sheet that takes the taps while the guide is heard out. It lies over the game (above every
   * view's things, under the first-time "how to play" card, the "all done" banner and the star) and
   * leaves the bar's own buttons free (onBar), a view's own help button (keepFree), and the speaker
   * picture when it is up.
   */
  private addShield(): void {
    const free = (x: number, y: number): boolean =>
      this.onBar(x, y) || this.freeSpots.some((spot) => spot.contains(x, y)) || (!!this.speakerMark && Math.hypot(x - SPEAKER_AT.x, y - SPEAKER_AT.y) <= 40);
    this.shield = this.add
      .zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT)
      .setDepth(90)
      .setName('listen-shield')
      .setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT), hitAreaCallback: (_area: Phaser.Geom.Rectangle, x: number, y: number) => !free(x, y) })
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
        this.resting.add(p);
        this.heldTap();
      });
    this.shield.disableInteractive();
    markState('listen', 'open');
  }

  /**
   * The wait is over: the shield comes down. Not while a finger that went down on it is still
   * resting there, though: until that finger lifts the shield goes on taking it, so its lift is not
   * judged as an answer (many games answer on the lift). Asked again every frame while one rests.
   */
  private lowerShield(): void {
    for (const p of this.resting) if (!p.isDown) this.resting.delete(p);
    if (this.hold || this.resting.size) return;
    if (this.shield?.scene && this.shield.input?.enabled) this.shield.disableInteractive();
  }

  /** A tap on the game while it waits. */
  private heldTap(): void {
    const hold = this.hold;
    // A later sitting: a tap cuts the explanation short. It is not judged, and the question is still heard.
    if (hold?.skip && this.svc.lines.speaking && !this.sayingQuestion()) return this.cutOpening();
    // The tap still answers: the guide, who is the one talking, bobs, and the cue sends a ring of sound from her.
    this.cue?.nudge();
    this.ignoredPress();
  }

  /** The line being said is the round's own question (setAsk, setQuestion), not the game's explanation. */
  private sayingQuestion(): boolean {
    const said = this.svc.lines.speaking;
    return !!said && this.questionNow().includes(said.id);
  }

  /** The round's question as it is said on its own: the short form where the view gave one, else what the guide repeats. */
  private questionNow(): readonly string[] {
    return this.question.length ? this.question : this.ask.length ? this.ask : this.openingAsk;
  }

  /**
   * The round's question in its short form, for a view whose opening line already holds the question
   * ("The turtle shows dots... How many dots? Tap the number."): said, and held, when a later sitting's
   * opening is cut short. The guide button goes on repeating what it did. `hear` sets it too.
   */
  setQuestion(ids: readonly string[]): void {
    this.question = ids;
  }

  /** Run a step once the opening has been said (now, when it already has): a line that must not cut into it. */
  afterOpening(run: () => void): void {
    if (this.hold?.kind === 'opening') this.openingThen.push(run);
    else run();
  }

  /**
   * Cut the opening's explanation short (a later sitting only). Where the panel says the opening,
   * the round's question is then said and held; where the view speaks for itself, the line being
   * said ends and the view goes on to its next one, which is held like any other. In a game of
   * finding pairs nothing is held after the cut (findsPairs).
   */
  private cutOpening(): void {
    const hold = this.hold;
    if (!hold) return;
    this.svc.sound.play(Tones.tap);
    markState('openingCut', ++this.cuts);
    hold.skip = false;
    if (!this.openingIds) {
      this.svc.lines.stop();
      // A pair game says nothing more that holds a tap: the wait ends here, not a moment of quiet later.
      if (this.pairGame) this.endListen('cut');
      return;
    }
    this.hush();
    // The opening is over here; the question that follows is a wait of its own.
    const q = this.questionNow();
    this.endListen('cut');
    if (!this.finished && q.length) this.hear(q);
  }

  /** A bar button that says something else was tapped during the opening: the opening was not heard out. */
  private barCut(): void {
    if (this.hold?.kind === 'opening') this.openingCut = true;
  }

  /** Say the game's opening and hold its taps: the panel knows the lines, so it knows when all were said. */
  private sayOpening(ids: readonly string[]): void {
    this.openingIds = ids;
    this.openingDone = false;
    this.openingCut = false;
    this.sayChain(ids, () => {
      // Muted part way through, the chain still runs to its end; that is not a hearing.
      if (this.soundOn()) this.openingDone = true;
    });
    this.beginHold('opening', this.sayingTimeOf(ids));
  }

  private soundOn(): boolean {
    return this.svc.sound.unlocked && !this.svc.sound.muted;
  }

  /**
   * Taps on the game wait from now until the guide has gone quiet (the line or lines being said have
   * ended and no new one began), or `capMs` at the latest. Calling it again while it holds starts the
   * wait again. For a view's own sounds; a round's question is asked with `hear`. `floorMs`: the
   * wait lasts at least this long, said or not (the next round is still being drawn).
   */
  listen(capMs: number, floorMs = 0): void {
    this.beginHold('other', capMs, { floorMs });
  }

  /**
   * Say a line that leads up to the next question ("Night two!", the name of the letter the dreidel
   * landed on): taps wait from now, and `next`, which asks the question, runs when the line ends.
   */
  sayThenAsk(id: string, next: () => void): void {
    this.listen(this.sayingTimeOf([id]));
    this.sayThen(id, next);
  }

  /**
   * Start a wait. With the sound off nothing is said: a round's question (and the opening) then
   * waits SOUND_OFF_MS, anything else only a moment.
   */
  private beginHold(kind: HoldKind, capMs: number, o: { floorMs?: number; fixedCap?: boolean; look?: boolean } = {}): void {
    if (!listeningOn() || this.finished || !this.shield) return;
    const round = kind === 'opening' || kind === 'ask';
    const silent = !this.soundOn();
    // A pair game holds a tap for its opening, as every game does, and for its look-help, and for nothing else.
    if (this.pairGame && !o.look && kind !== 'opening') {
      if (round && silent && this.byEar) this.showSpeaker();
      return;
    }
    const rule = new Hold(this.clockMs, { capMs, floorMs: o.floorMs, fixedCap: o.fixedCap, quietMs: silent && round ? SOUND_OFF_MS : QUIET_MS });
    const said = this.svc.lines.speaking;
    if (said) rule.began(this.clockMs, lineMs(said, CLIP_MS), CLIP_MS(said.audio));
    // A question asked while the opening is still held belongs to the opening: it ends as one wait.
    const opening = this.hold?.kind === 'opening' && kind !== 'opening' && kind !== 'wrong';
    this.hold = { rule, kind: opening ? 'opening' : kind, skip: opening ? this.hold!.skip : kind === 'opening' && !this.firstHearing, from: opening ? this.hold!.from : this.clockMs, look: o.look };
    this.shield.setInteractive();
    markState('listen', 'hold');
    markState('holdKind', this.hold.kind);
    // The look-help of a pair game is a wait the cards themselves show: the guide alone, no curtain, no "your turn".
    this.cue?.hold(this.hold.kind, rule.expectedLeftMs(this.clockMs), !!o.look);
    if (round && silent && this.byEar) this.showSpeaker();
  }

  /** A line began (`said`) or ended (null). */
  private heard(said: SaidNow | null): void {
    if (said) this.lineFromWall = performance.now();
    const hold = this.hold;
    if (!hold) return;
    // A clip's real length goes with it: a line that "ends" long before that was not heard (a clip that failed).
    if (said) hold.rule.began(this.clockMs, lineMs(said, CLIP_MS), CLIP_MS(said.audio));
    // An end that arrives after the next line has begun (see create) is not a silence.
    else if (!this.svc.lines.speaking) hold.rule.ended(this.clockMs, performance.now() - this.lineFromWall);
  }

  /** Every frame: is the wait over? */
  private tickHold(): void {
    const hold = this.hold;
    if (!hold) return;
    if (hold.later && hintDue(this.clockMs, hold.later.at, this.svc.lines.speaking !== null)) {
      const run = hold.later.run;
      hold.later = undefined;
      run();
    }
    const why = hold.rule.tick(this.clockMs);
    if (why) this.endListen(why);
  }

  private endListen(why: HoldEnd | 'cut' | 'done' = 'done'): void {
    const hold = this.hold;
    if (!hold) return;
    this.hold = null;
    this.lowerShield();
    // Nothing opens when the game is done ("All done!" is up, or it could not load): the cue just goes.
    // Else it leaves when the shield is really down: with a finger resting on it, not before that finger lifts.
    this.cue?.open(why !== 'done' && !this.finished && this.cuedAt === null && !this.broken);
    markState('listen', 'open');
    markState('holdEnd', why);
    // How long this wait lasted on the panel's clock, for the browser tests and the sweep's measures.
    markState('holdMs', Math.round(this.clockMs - hold.from));
    // Only a question heard out starts the 1.5 seconds of a hasty tap: a card's word or a hint is not one.
    if (opensQuestion(hold.kind)) this.openedAt = this.clockMs;
    // "Heard" is saved when the voice reaches the end: not a cap, not a cut, not a closed game, and
    // not a voice that ended at once (`short`: a clip that failed, with no other voice to say it).
    if (hold.kind === 'opening' && this.firstHearing && why === 'heard' && !this.openingCut && (this.openingIds === null || this.openingDone)) {
      if (this.svc.progress.markGameHeard(this.launch.kind)) markState('heard', this.launch.kind);
    }
    // The quiet pointer to the next thing waits its 8 seconds from the end of the explanation, not from its start.
    if (this.guideTarget && !this.guideRing && !this.finished) {
      this.guideTimer?.remove();
      this.guideTimer = this.time.delayedCall(8000, () => this.showGuideRing());
    }
    if (hold.kind === 'opening' && this.openingThen.length) {
      const steps = this.openingThen;
      this.openingThen = [];
      if (!this.finished) for (const run of steps) run();
    }
  }

  /**
   * Say what the child has to hear before answering (this round's question), and hold the game's taps
   * until it has been said. Every game whose question changes from round to round asks each round
   * with this. With the sound off nothing is said and taps wait a second (src/core/listen.ts).
   */
  hear(ids: readonly string[], then?: () => void): void {
    if (this.finished || ids.length === 0) return;
    this.pace.newQuestion();
    this.question = ids;
    this.soundAsk = null;
    this.sayChain(ids, then);
    this.beginHold('ask', this.sayingTimeOf(ids));
  }

  /**
   * This round's question is a sound the game plays itself (an animal's call), `ms` long: taps wait
   * while it plays. `again` plays it once more (the sound came back on); `fresh` is false for a
   * replay, which is the same question.
   */
  hearSound(ms: number, again: () => void, fresh = true): void {
    if (this.finished) return;
    if (fresh) this.pace.newQuestion();
    this.soundAsk = again;
    this.beginHold('ask', ms + QUIET_MS, { floorMs: this.soundOn() ? ms : 0 });
  }

  /**
   * Say something the child should hear before the next tap that is not a question of its own (the
   * word on a card just turned over, "A match!"): taps wait while it is said, and only a moment with
   * the sound off.
   */
  sayAndWait(ids: readonly string[], then?: () => void): void {
    if (this.finished || ids.length === 0) return;
    this.sayChain(ids, then);
    this.beginHold('other', this.sayingTimeOf(ids));
  }

  /**
   * The speaker picture: this question is only a sound, and the sound is off. A tap on it turns the sound on,
   * unless a grown-up has locked the sound: then it shakes its head and changes nothing, like the top bar's speaker.
   */
  private showSpeaker(): void {
    if (this.book.recorded) {
      this.book.unrecorded();
      markState('recorded', 'no');
    }
    if (this.speakerMark) return;
    const mark = this.add.image(SPEAKER_AT.x, SPEAKER_AT.y, Tex.SpeakerOff).setScale(0.75).setDepth(91).setName('listen-speaker');
    mark.setInteractive({ useHandCursor: true }).on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (this.svc.sound.locked) {
        this.svc.sound.toggleMute();
        markState('muteRefused', String(this.svc.sound.refusals));
        if (!reducedMotion(this.svc.progress.child.calm)) wiggle(this, mark, 6);
        return;
      }
      this.svc.sound.unlock();
      this.svc.sound.setMuted(false);
      this.svc.sound.play(Tones.tap);
    });
    this.speakerMark = mark;
    markState('speaker', 'shown');
    if (!reducedMotion(this.svc.progress.child.calm)) bounce(this, mark, 1.2);
  }

  private hideSpeaker(): void {
    this.speakerMark?.destroy();
    this.speakerMark = undefined;
    markState('speaker', 'none');
  }

  /**
   * Where this tap landed: the top thing under the finger and the place (the growing wait asks "the
   * same answer again?"). Right for a game answered by one tap on one thing; a game where the tap
   * does not say what was answered names the answer itself (`feedback`'s `answer`).
   */
  private tapAt(): TapAt | null {
    const p = this.input.activePointer;
    if (!p) return null;
    const under = this.input.sortGameObjects(this.input.hitTestPointer(p), p);
    return { key: under[0] ?? null, x: p.x, y: p.y };
  }

  /**
   * After a wrong try: say the hint and hold the next tap while it is said, HINT_LONGEST_MS at most.
   * A hasty wrong tap, or the same wrong answer again, first gets "Slow down. Listen first." and a
   * wait that is GROW_MS longer (twice at most); not in Play. `tapped` is false where the game itself
   * judged (a block left resting on a wrong letter): nobody tapped, so nothing waits. `answer`: what
   * was answered, where the view names it (else it is where the tap landed).
   */
  private afterWrong(ids: readonly string[], tapped: boolean, answer?: string | number): void {
    const sayHint = (): void => {
      if (ids.length === 1) this.say(ids[0]!);
      else if (ids.length) this.sayChain(ids);
    };
    if (!tapped || !listeningOn() || this.finished) return sayHint();
    const hintMs = ids.reduce((sum, id) => sum + lineMs(this.svc.lines.get(id), CLIP_MS), 0);
    const extra = this.mode === 'play' ? 0 : this.pace.wrong(this.openedAt === null ? null : this.clockMs - this.openedAt, answer === undefined ? this.tapAt() : answerAt(answer));
    if (extra <= 0) {
      sayHint();
      this.beginHold('wrong', wrongHold(hintMs, 0).capMs, { fixedCap: true });
      return;
    }
    markState('slowDown', ++this.slowDowns);
    this.say(line('activity.slow-down'));
    const { capMs, floorMs } = wrongHold(hintMs, extra);
    this.beginHold('wrong', capMs, { floorMs, fixedCap: true });
    if (this.hold) this.hold.later = { at: this.clockMs + extra, run: () => void (!this.finished && sayHint()) };
    else sayHint();
  }

  /**
   * Say a line now (cancels any chain still playing; a step waiting in sayThen runs first).
   * Once the game has finished only its closing lines are said: a view's late timer or a tap on the
   * guide would cut them off, and the panel then waited out its 12 seconds in silence.
   */
  say(id: string): boolean {
    if (this.finished) return false;
    this.flushThen();
    this.chain++;
    return this.svc.lines.say(id);
  }

  /**
   * Stop what is being read out, and the lines queued after it: for words the child's last move has
   * made untrue (the clue to a treasure that has just been dug up). A step waiting in sayThen runs first.
   */
  hush(): void {
    this.flushThen();
    this.chain++;
    this.svc.lines.stop();
  }

  /** Say lines one after another; any new line said in between cancels the rest. Nothing after the game has finished (see say). */
  sayChain(ids: readonly string[], then?: () => void): void {
    if (this.finished) return;
    this.runChain(ids, then);
  }

  private runChain(ids: readonly string[], then?: () => void): void {
    this.flushThen();
    const token = ++this.chain;
    const next = (i: number) => {
      if (token !== this.chain) return;
      if (i >= ids.length) {
        then?.();
        return;
      }
      if (!this.svc.lines.say(ids[i])) {
        // Muted (or no sound yet): skip the words, keep the pacing short.
        this.time.delayedCall(400, () => next(ids.length));
        return;
      }
      const id = ids[i];
      const off = this.svc.lines.onSpeak((l, speaking) => {
        if (l.id !== id || speaking) return;
        off();
        next(i + 1);
      });
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    };
    next(0);
  }

  /**
   * Say the line that tells the child what to do now; the guide button repeats it. It is this step's
   * question, so taps wait until it has been said (`hear`).
   */
  instruct(id: string): void {
    this.instruction = id;
    this.hear([id]);
  }

  /**
   * The game's own short question (the name plate's second line: "How many dots?", "Which number is
   * bigger?"), for a game that asks the same thing of every round's things. Such a game says its
   * opening once and asks each later round with `hear([shortAsk])`.
   */
  get shortAsk(): string {
    return gameAskLine(this.launch.kind);
  }

  /** Change what the guide button repeats, without saying it now. */
  setInstruction(id: string): void {
    this.instruction = id;
  }

  /**
   * The lines for what is asked right now (the letter or number to write), so
   * the guide button says them after the game's instruction. A child who
   * missed which one can hear it again. Not said now. `alone` leaves the
   * instruction out, for a later step it no longer fits (the shop's "add the
   * prices" once the child is working out the change).
   */
  setAsk(ids: readonly string[], alone = false): void {
    this.ask = ids;
    this.askAlone = alone;
  }

  /**
   * Say a line, then (when it ends) say the next line or run a step. Unlike
   * sayChain the step always runs: a newer line runs it first, and muted it
   * runs right away. Views that move the game on after a line use this.
   */
  sayThen(id: string, next: string | (() => void)): void {
    // After the end, a step still asked for is dropped like the ones finish drops (PANT-2401).
    if (this.finished) return;
    this.flushThen();
    this.chain++;
    const run = typeof next === 'string' ? () => this.say(next) : next;
    if (!this.svc.lines.say(id)) {
      run();
      return;
    }
    // In case a voice never reports the end of the line, go on after a generous guess.
    const words = this.svc.lines.get(id).text.split(/\s+/).length;
    const timer = this.time.delayedCall(1500 + words * 500, () => this.flushThen());
    this.then = { id, run, timer };
  }

  /** Forget the step waiting on a line without running it. */
  private dropThen(): void {
    this.then?.timer.remove();
    this.then = null;
  }

  private flushThen(): void {
    const then = this.then;
    if (!then) return;
    this.then = null;
    then.timer.remove();
    then.run();
  }

  /**
   * The shared response for rules that report a Feedback (src/core/activity.ts):
   * wrong gets the soft sound, the hint line and a wiggle; right a tap; done a
   * sparkle. Returns the feedback so the view can go on.
   *
   * "done" means the whole game is over, so the "all done" cue comes up at once (allDone). A view
   * whose rules end only a part of the game (the Hanukkah window's menorah, before the decorating)
   * passes `more`.
   */
  react<H extends string>(
    fb: Feedback<H>,
    hintLine: (hint: H) => string,
    target?: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject,
    more = false,
  ): Feedback<H> {
    if (fb.kind === 'wrong') {
      // The quiet pointer to the answer comes with the third wrong try, as the glow does (rules.ts).
      if (this.book.react(fb).point) this.showGuideRing();
      this.svc.sound.play(Tones.oops);
      markState('hint', fb.hint);
      this.afterWrong([hintLine(fb.hint)], true);
      if (target) this.shake(target);
    } else if (fb.kind === 'right' || fb.kind === 'done') {
      this.hideGuideRing();
      this.pace.newQuestion();
      const over = fb.kind === 'done' && !more;
      // The end has its own sound (allDone); two at once would blur it.
      if (!over) this.svc.sound.play(fb.kind === 'done' ? Tones.sparkle : Tones.tap);
      markState('hint', 'none');
      this.saved(this.book.react(fb).step);
      if (over) this.allDone();
    }
    return fb;
  }

  /** A little pop on a thing the child got right. */
  pop(target: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform): void {
    bounce(this, target, 1.15);
  }

  /** A cheer after a right answer. */
  praise(): void {
    if (this.finished) return;
    this.svc.lines.sayOneOf(lineGroup('activity.yes.'));
    this.chain++;
  }

  /**
   * The shared response to a tap: right gets a happy sound; wrong gets a soft
   * sound and the hint line (or lines, said in a row), and from the third try `show` makes the answer glow.
   * After a wrong tap the game's taps wait while the hint is said (4 seconds at most, longer after a hasty tap: afterWrong), so fast wrong
   * taps do not climb to the glow one after another (src/core/listen.ts).
   *
   * A right answer that is `done` ends the whole game, so the "all done" cue comes up at once
   * (allDone), whatever the view still says or shows before it calls finish. A view whose rules end
   * only a part of the game (a maker's build step, before the decorating) passes `more`.
   *
   * `answer` names what was answered, for "the same wrong answer again" (src/core/listen.ts). Left
   * out, the answer is the thing tapped and where: right for one tap on one thing. A game where that
   * is not the answer gives it: the thing picked and the place it was put (a flag and a bucket, a
   * card and a picture), both cards of a pair, the count in the boat when it is sent off.
   */
  feedback(out: Outcome, hint: { say: string | readonly string[]; show: () => void; answer?: string | number }, more = false, hold = true): void {
    if (out.verdict === 'ignored') return;
    // A puzzle game counts the whole sitting: `whole` is its one round, given with the answer that ends the game.
    const whole = this.puzzle?.note(out);
    if (out.verdict === 'right') {
      this.hideGuideRing();
      this.pace.newQuestion();
      const over = out.done && !more;
      // The end has its own sound (allDone); two at once would blur it.
      if (!over) this.svc.sound.play(out.roundDone ? Tones.sparkle : Tones.tap);
      markState('hint', 'none');
      // The book notes the answer, and saves the round it ends (a puzzle: only the one that ends the game).
      this.saved(this.book.answer(out, whole));
      if (over) this.allDone();
      return;
    }
    if (out.hint === 'show') this.showGuideRing();
    this.book.answer(out, whole);
    this.svc.sound.play(Tones.oops);
    markState('hint', out.hint);
    // `hold` is false where the game itself judged (a block left resting on a wrong letter): nobody tapped.
    this.afterWrong(typeof hint.say === 'string' ? (hint.say ? [hint.say] : []) : hint.say, hold, hint.answer);
    if (out.hint === 'show') hint.show();
  }

  /**
   * A pulsing golden ring: "here it is". With `shape` (points from x, y) the ring is that outline,
   * not a circle. It pulses four times and is gone, and the ring is given back. It is drawn over
   * the listening cue's curtains (CUE_OVER): help shown while taps wait is never under the cloth.
   *
   * With `stays` the ring belongs to the caller, who ends it with `endGlow` (a pair game: the glow
   * lasts as long as the turn it helps). It is thicker and warmer, so that it is seen on a board of
   * cards, and it pulses for as long as it is up; in Calm Mode and with reduced motion it is steady.
   */
  glow(x: number, y: number, r: number, shape?: readonly { x: number; y: number }[], stays = false): Phaser.GameObjects.Arc | Phaser.GameObjects.Graphics {
    // The answer had to be shown: the round counts as "needed the glow".
    this.book.shown();
    if (stays) {
      const ring = this.add.graphics({ x, y }).setDepth(CUE_OVER).setName('glow-turn');
      // A wide dark-gold band with a bright one inside it: seen on a light card and on a dark one.
      for (const [width, color] of [[20, Palette.sunDark], [9, Palette.sun]] as const) {
        ring.lineStyle(width, color, 1);
        if (shape) ring.strokePoints(shape as Phaser.Types.Math.Vector2Like[], true, true);
        else ring.strokeCircle(0, 0, r);
      }
      if (!reducedMotion(this.svc.progress.child.calm)) this.tweens.add({ targets: ring, scale: 1.05, alpha: 0.6, duration: 420, yoyo: true, repeat: -1 });
      return ring;
    }
    const ring = shape
      ? this.add.graphics({ x, y }).lineStyle(10, Palette.sun, 1).strokePoints(shape as Phaser.Types.Math.Vector2Like[], true, true).setDepth(CUE_OVER).setName('glow-shape')
      : this.add.circle(x, y, r).setStrokeStyle(10, Palette.sun, 1).setDepth(CUE_OVER).setName('glow-ring');
    // steady-ok: the ring is made here for this one pulse and destroyed when it ends
    this.tweens.add({ targets: ring, scale: 1.18, alpha: 0.35, duration: 380, yoyo: true, repeat: 3, onComplete: () => ring.destroy() });
    return ring;
  }

  /** End a ring that `glow` gave back: at once, wherever its pulse is. */
  endGlow(ring: Phaser.GameObjects.GameObject): void {
    this.tweens.killTweensOf(ring);
    ring.destroy();
  }

  /** A little "no" wiggle. */
  shake(target: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject, tries = 3): void {
    // A thing still gliding home (a wrong drop) is not at rest yet, so the wiggle waits a moment and tries
    // again: at 30 and 60 frames a second the glide ends in the very frame its "then wiggle" timer fires.
    if (wiggle(this, target, 12) || tries <= 0) return;
    this.time.delayedCall(50, () => {
      if (target.scene === this) this.shake(target, tries - 1);
    });
  }

  private guideTarget?: {x: number; y: number};
  private guideRing?: Phaser.GameObjects.Arc;
  private guideTimer?: Phaser.Time.TimerEvent;

  private hideGuideRing(): void {
    this.guideTimer?.remove();
    this.guideTimer = undefined;
    if (this.guideRing) {
      this.tweens.killTweensOf(this.guideRing);
      this.guideRing.destroy();
      this.guideRing = undefined;
    }
    markState('guideRing', '');
  }

  /** A quiet visual cue. Keep the spoken second-try demonstrations and their scoring separate. */
  showGuideRing(): void {
    // While the guide is still explaining, the pointer waits: endListen starts its 8 seconds again.
    if (!this.guideTarget || this.guideRing || this.finished || this.listening) return;
    const {x,y} = this.guideTarget;
    const ring = this.guideRing = this.add.circle(x,y,56).setStrokeStyle(6,Palette.sun).setDepth(CUE_OVER - 0.1).setName('guide-ring');
    markState('guideRing', Math.round(x) + ',' + Math.round(y));
    if (!this.svc.progress.child.calm) {
      this.tweens.add({targets:ring,scale:1.13,alpha:.55,duration:800,yoyo:true,repeat:-1});
    }
  }

  /** Follow the live answer, including a change from a carried item to its bin. */
  setTarget(x: number, y: number): void {
    markState('target', `${Math.round(x)},${Math.round(y)}`);
    if (!['numbers', 'woods', 'shore', 'maker'].includes(this.launch.worldId) &&
        !['harvest', 'harvest-walk', 'corn-for-each'].includes(this.launch.kind)) return;
    if (this.guideTarget?.x === x && this.guideTarget.y === y && (this.guideTimer || this.guideRing)) return;
    this.hideGuideRing();
    this.guideTarget = {x,y};
    this.guideTimer = this.time.delayedCall(8000, () => this.showGuideRing());
  }

  /** Nothing to point at (for instance while the last item flies to its basket). */
  clearTarget(): void {
    this.hideGuideRing();
    this.guideTarget = undefined;
    markState('target', '');
  }

  /**
   * The whole game is done, and the child is told so at once: an "All done!" banner drops over the
   * name plate with a burst of little stars, and the finish sound plays. It is nothing like the
   * tap and check mark of one right answer, and it does not wait for the view: a view may still
   * read out the last word before it calls finish (founder play-test 2026-12-22: the gap between
   * the last answer and the star "makes it really uncertain"). feedback and react call it on the
   * answer that ends the game; a view that ends another way calls it itself. Says nothing, so the
   * view's own words are never cut; finish says the "all done" line. Safe to call twice.
   */
  allDone(): void {
    if (this.cuedAt !== null) return;
    this.cuedAt = this.time.now;
    // A wait that ended a moment ago opens nothing now: no "your turn" over the end's own sound.
    this.cue?.over();
    this.linesAtCue = this.linesBegun;
    this.hideGuideRing();
    this.svc.sound.play(Tones.allDone);
    const still = reducedMotion(this.svc.progress.child.calm);
    const n = ACTIVITY_NAME;
    const b = ALL_DONE;
    const x = this.launch.from === SceneKey.Hub && !this.launch.noCloud ? n.hubX : n.x;
    const g = this.add.graphics();
    g.fillStyle(Palette.wood, 1).fillRoundedRect(-b.width / 2 - b.border, -b.height / 2 - b.border, b.width + 2 * b.border, b.height + 2 * b.border, 34);
    g.fillStyle(Palette.sun, 1).fillRoundedRect(-b.width / 2, -b.height / 2, b.width, b.height, 28);
    // A check in a green circle: the picture of "finished" for a child who does not read yet.
    const cx = -b.width / 2 + 52;
    g.fillStyle(Palette.white, 1).fillCircle(cx, 0, 32);
    g.fillStyle(Palette.leafDark, 1).fillCircle(cx, 0, 27);
    const tick = [
      { x: cx - 13, y: 1 },
      { x: cx - 4, y: 11 },
      { x: cx + 14, y: -10 },
    ];
    g.lineStyle(8, Palette.white, 1).strokePoints(tick);
    g.fillStyle(Palette.white, 1);
    tick.forEach((p) => g.fillCircle(p.x, p.y, 4));
    const words = this.add
      .text(18, 0, 'All done!', { fontFamily: FONT, fontSize: `${b.font}px`, fontStyle: 'bold', color: PaletteHex.ink })
      .setOrigin(0.5)
      .setName('all-done-words');
    const star = this.add.image(b.width / 2 - 46, -2, Tex.Star).setScale(0.5);
    const banner = this.add.container(x, n.y, [g, words, star]).setDepth(95).setName('all-done');
    markState('allDone', this.launch.kind);
    if (still) return;
    // The banner drops in, and little stars pop all over the panel and drift up.
    banner.setY(n.y - 150);
    this.tweens.add({ targets: banner, y: n.y, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: star, angle: 360, duration: 700, ease: 'Cubic.easeOut' });
    const p = ACTIVITY_PANEL;
    for (let i = 0; i < b.stars; i++) {
      const sx = p.x + 60 + ((i + Math.random()) / b.stars) * (p.width - 120);
      const sy = p.y + 130 + Math.random() * (p.height - 220);
      const k = 0.28 + Math.random() * 0.26;
      const little = this.add.image(sx, sy, Tex.Star).setScale(0).setDepth(94).setAngle(Math.random() * 40 - 20);
      this.tweens.add({ targets: little, scale: k, duration: 200, delay: i * 22, ease: 'Back.easeOut' });
      this.tweens.add({ targets: little, y: sy - 70, alpha: 0, angle: little.angle + 90, duration: 650, delay: 260 + i * 22, ease: 'Sine.easeIn', onComplete: () => little.destroy() });
    }
  }

  /** The activity is done: the "all done" cue (if the last answer has not shown it), a big star, the closing lines, then back to the world for the reward. */
  finish(doneLine: string): void {
    if (this.finished) return;
    this.endRound();
    // Nothing is being asked any more: the guide goes back to the opening line alone.
    this.setAsk([]);
    // A step still waiting on a line (the last round's "yes", then its ask) is dropped, not run: run later,
    // it would cut into the closing lines and the done line would never be said (PANT-2401).
    this.dropThen();
    // So are the lines a view still had queued (the rest of a clue): the one being said may end, nothing new begins after the star.
    this.chain++;
    this.allDone();
    this.endListen();
    this.finished = true;
    this.book.close();
    this.locked = true;
    markState('activity', `${this.launch.kind}:done`);
    this.clearTarget();
    const sinceCue = this.time.now - (this.cuedAt ?? this.time.now);
    // The star has its sparkle when the cue came with the last answer; with the cue just up, the finish sound is still playing.
    if (sinceCue >= ALL_DONE.soundMs) this.svc.sound.play(Tones.sparkle);
    const star = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 40, Tex.Star).setScale(0).setDepth(100);
    if (reducedMotion(this.svc.progress.child.calm)) star.setScale(2);
    else this.tweens.add({ targets: star, scale: 2, angle: 360, duration: 700, ease: 'Back.easeOut' });
    let closed = false;
    const done = () => {
      if (closed) return;
      closed = true;
      if (!this.svc.areaLock.allowsActivityClose()) {
        // Locked to this single activity: award the star directly and replay cleanly.
        this.svc.progress.complete(this.launch.worldId, this.launch.activityId);
        this.scene.restart({ ...this.launch, switched: true });
        return;
      }
      this.closePanel(true);
    };
    // The star takes a tap only once the done line has begun: a tap meant for the last item, landing as the
    // star appears, would otherwise close the panel before the done line is ever said (PANT-2401).
    const off = this.svc.lines.onSpeak((l, speaking) => {
      if (l.id !== doneLine || !speaking) return;
      off();
      star.setInteractive({ useHandCursor: true }).on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, done);
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    // "Good job! All done!" first, in the same words as the banner, then the game's own closing line.
    const lines = [line('activity.all-done'), ...(this.book.wentUp ? [line('activity.level-up')] : []), doneLine];
    let begun = false;
    const begin = () => {
      if (begun) return;
      begun = true;
      this.runChain(lines, () => this.time.delayedCall(500, done));
      // The backstop, should a voice never report the end of a line.
      this.time.delayedCall(12_000, done);
    };
    // The words wait only for the finish sound, when the cue has just come up; after a view's last word they start at once.
    this.time.delayedCall(Math.max(0, ALL_DONE.soundMs - sinceCue), () => {
      // A line the view began with the last answer (the last dot's number) is still teaching: it ends first.
      // A line from before the answer (the ask, a hint) is cut, as it always was.
      const teaching = this.linesBegun > this.linesAtCue ? this.svc.lines.speaking : null;
      if (!teaching) return begin();
      const heard = this.svc.lines.onSpeak((l, speaking) => {
        if (speaking || l !== teaching) return;
        heard();
        begin();
      });
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, heard);
      this.time.delayedCall(ALL_DONE.lastWordMs, begin);
    });
  }

  /**
   * Note an answer in the round being played; the worst one counts (first, then hint, then glow).
   * `free`: this round could not be missed (a memory game's last pair), so it is saved but tells the
   * learning engine nothing.
   */
  noteRound(result: RoundResult, free = false): void {
    this.book.note(result);
    if (free) this.book.unmissable();
  }

  /**
   * A round ended: save how it went in the child's skill record, which may
   * move the level for the next time this activity opens. Going up gets a
   * cheer; going down is never mentioned.
   */
  endRound(): void {
    this.saved(this.book.endRound());
  }

  /** A round was saved (null: it was not): the tests read what it did to her level. */
  private saved(step: LevelStep | null): void {
    if (step) markState('round', step);
  }

  /** Back to the world; with `earned`, the world gives the star, sticker and surprise. */
  private closePanel(earned: boolean): void {
    const { worldId, activityId, kind, fromTrail } = this.launch;
    this.chain++;
    const durationMs = Math.max(0, Date.now() - this.startedAtMs);
    // The rounds that measure her: a round nobody could miss (a memory game's last pair) is not one.
    const rounds = this.book.judged;
    let firstCount = 0;
    let hintCount = 0;
    let glowCount = 0;
    for (const r of rounds) {
      if (r === 'first') firstCount++;
      else if (r === 'hint') hintCount++;
      else glowCount++;
    }
    this.game.events.emit(ACTIVITY_CLOSED, {
      worldId,
      activityId,
      kind,
      earned,
      durationMs,
      rounds,
      firstCount,
      hintCount,
      glowCount,
      fromTrail: Boolean(fromTrail),
      // A sitting that was not recorded (a question that is only a sound, the sound off) teaches the model nothing.
      recorded: this.book.recorded,
    } satisfies ActivityClosed);
    const resumeKey = this.launch.from ?? SceneKey.World;
    if (!fromTrail && this.scene.isPaused(resumeKey)) {
      this.scene.resume(resumeKey);
    }
    if (earned && !fromTrail) this.game.events.emit(ACTIVITY_DONE, { worldId, activityId } satisfies ActivityDone);
    this.scene.stop();
  }
}
