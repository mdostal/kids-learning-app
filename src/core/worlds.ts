import { gameFamily, gamePicture, type KindFamily } from './gameList';
import { Palette } from './palette';

/** Scene keys used by Phaser. Kept here so logic and tests don't need Phaser. */
export const SceneKey = {
  Boot: 'boot',
  Hub: 'hub',
  World: 'world',
  Activity: 'activity',
  Ui: 'ui',
  Book: 'book',
  Map: 'map',
  Geo: 'geo',
  Diwali: 'diwali',
  Greece: 'greece',
  Italy: 'italy',
  Norway: 'norway',
  Finland: 'finland',
  China: 'china',
  Japan: 'japan',
  Korea: 'korea',
  Who: 'who',
  Shop: 'shop',
} as const;
export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

export type PropArt = 'tree' | 'bush' | 'flower' | 'fir-tree' | 'snowman' | 'present' | 'kinara' | 'corn' | 'basket' | 'mkeka' | 'menorah-lit' | 'dreidel' | 'gelt' | 'latke-plate' | 'gingerbread-house' | 'lamp-post' | 'window-house' | 'fence' | 'wreath' | 'pinecone' | 'holly' | 'pouch' | 'apple' | 'wheat' | 'carrot' | 'rock-pool' | 'shell' | 'dock' | 'workbench' | 'shop-stall';

/** A decoration from docs/art placed in a scene, in design pixels (x, y is the bottom centre). */
export interface Prop {
  art: PropArt;
  x: number;
  y: number;
  scale?: number;
}

/** Art shown on a sticker (texture keys of docs/art files). No cloud: it is white, like the sticker backing. */
export type StickerArt = 'star' | 'flower' | 'tree' | 'bush' | 'door' | 'home-door' | 'fir-tree' | 'ornament' | 'present' | 'snowman' | 'sled' | 'menorah-lit' | 'dreidel' | 'latke-plate' | 'crayon' | 'kinara' | 'corn' | 'basket' | 'unity-cup' | 'mkeka' | 'ornament-basket' | 'wreath' | 'pouch' | 'dreidel-letters' | 'mazao' | 'muhindi' | 'big-tree' | 'gingerbread-house' | 'window' | 'kwanzaa-table' | 'scene-frame' | 'snow-friend' | 'letter-flower' | 'letter-block' | 'letter-wheel' | 'frog' | 'bubble-letter' | 'holiday-block' | 'crab' | 'bucket' | 'ten-boat' | 'frog-log' | 'bird' | 'fish-net' | 'turtle' | 'apple-basket' | 'pier' | 'buoy' | 'hungry-fish' | 'seal' | 'stepping-stones' | 'crayon-box' | 'paintbrush' | 'maze' | 'dot-picture' | 'cards' | 'ladybug' | 'sun-shape' | 'banner' | 'kite' | 'rainbow' | 'fishbowl' | 'snail' | 'ladder' | 'camel-hills' | 'zigzag-ribbon' | 'two-hearts' | 'pencil' | 'seed-pot' | 'bee' | 'lily-pad' | 'train' | 'drum' | 'drum-sticks' | 'robot' | 'shell' | 'firefly-jar' | 'leaf-basket' | 'field-book' | 'color-bucket' | 'magnifier' | 'critter-parade' | 'shop-awning' | 'sorter-box' | 'bead-string' | 'coin-purse' | 'shop-bell' | 'ruler-ribbon' | 'weigh-scale' | 'word-tree' | 'bubble-wand' | 'card' | 'big-block' | 'puzzle-piece' | 'word-pieces' | 'block-house' | 'my-room' | 'quilt' | 'season-badge' | 'loop-ribbon' | 'quill' | 'ink-pot' | 'crown' | 'caterpillar' | 'xylophone' | 'ear' | 'frog-drum' | 'breath-cloud' | 'letter-leaf' | 'shape-sign' | 'rhyme-basket' | 'sound-basket' | 'checklist' | 'season-tree' | 'treasure-chest' | 'speech-bubble' | 'bee-badge' | 'notebook' | 'name-sign' | 'card-envelope' | 'trace-zigzag' | 'trace-triangle' | 'trace-big-e' | 'trace-big-a' | 'trace-big-d' | 'trace-two' | 'trace-small-a' | 'trace-small-t' | 'trace-small-n' | 'trace-small-e' | 'trace-big-small' | 'trace-loops' | 'trace-cursive-u' | 'trace-cursive-a' | 'trace-cursive-c' | 'trace-cursive-join' | 'letter-pair-tiles' | 'letter-tiles' | 'letter-dice' | 'letter-sound' | 'first-sound-apple' | 'dot-flash' | 'number-gap' | 'number-steps' | 'skip-stones' | 'look-find' | 'owlet-nest';

/** The learning activities a spot can open (src/core/activities, src/scenes/activities). */
<<<<<<< HEAD
export type ActivityKind = 'decorate' | 'count' | 'presents' | 'maze' | 'coloring' | 'menorah' | 'dreidel' | 'latkes' | 'hanukkah-coloring' | 'kinara' | 'harvest' | 'pattern' | 'ornament-hunt' | 'wreath-walk' | 'gelt-hunt' | 'dreidel-letters' | 'harvest-walk' | 'corn-for-each' | 'trim-tree' | 'gingerbread' | 'hanukkah-window' | 'kwanzaa-table' | 'snow-friend' | 'sticker-scene' | 'find-letter' | 'spin-blocks' | 'letter-wheel' | 'picture-word' | 'missing-letter' | 'holiday-words' | 'letter-pairs' | 'letter-tiles' | 'letter-dice' | 'letter-sounds' | 'first-sound' | 'abc-train' | 'rhyme-time' | 'syllable-clap' | 'blend-it' | 'count-tap' | 'match-amount' | 'ten-frame' | 'hop-in' | 'fly-away' | 'more-or-less' | 'quick-look' | 'make-ten' | 'number-line' | 'missing-number' | 'hungry-fish' | 'order-numbers' | 'skip-count' | 'shape-hunt' | 'shape-sort' | 'patterns' | 'coins' | 'shop-change' | 'measure' | 'balance' | 'calm-coloring' | 'free-draw' | 'calm-maze' | 'dot-to-dot' | 'memory' | 'warm-up-lines' | 'trace-shapes' | 'print-upper-lines' | 'print-upper-slants' | 'print-upper-curves' | 'trace-numbers' | 'print-lower-c' | 'print-lower-down' | 'print-lower-humps' | 'print-lower-rest' | 'letter-partners' | 'free-letters' | 'cursive-warm-up' | 'cursive-lower-1' | 'cursive-lower-2' | 'cursive-upper' | 'cursive-joins' | 'firefly-numbers' | 'leaf-sort' | 'shell-sort' | 'tide-pool-count' | 'color-hunt' | 'word-family' | 'sight-pop' | 'sight-memory' | 'big-blocks' | 'compound-words' | 'build-house' | 'my-room' | 'pattern-quilt' | 'season-tree' | 'jigsaw' | 'xylophone' | 'sound-match' | 'rhythm' | 'breathing' | 'letter-leaves' | 'shape-walk' | 'rhyme-basket' | 'first-sound-hunt' | 'scavenger-list' | 'season-sort' | 'treasure-map' | 'sentence-builder' | 'spelling-bee' | 'write-words' | 'my-name' | 'greeting-card' | 'look-find' | 'sound-bench' | 'sound-bee' | 'slide-sled' | 'read-reveal';
export const ACTIVITY_KINDS: readonly ActivityKind[] = ['decorate', 'count', 'presents', 'maze', 'coloring', 'menorah', 'dreidel', 'latkes', 'hanukkah-coloring', 'kinara', 'harvest', 'pattern', 'ornament-hunt', 'wreath-walk', 'gelt-hunt', 'dreidel-letters', 'harvest-walk', 'corn-for-each', 'trim-tree', 'gingerbread', 'hanukkah-window', 'kwanzaa-table', 'snow-friend', 'sticker-scene', 'find-letter', 'spin-blocks', 'letter-wheel', 'picture-word', 'missing-letter', 'holiday-words', 'letter-pairs', 'letter-tiles', 'letter-dice', 'letter-sounds', 'first-sound', 'abc-train', 'rhyme-time', 'syllable-clap', 'blend-it', 'count-tap', 'match-amount', 'ten-frame', 'hop-in', 'fly-away', 'more-or-less', 'quick-look', 'make-ten', 'number-line', 'missing-number', 'hungry-fish', 'order-numbers', 'skip-count', 'shape-hunt', 'shape-sort', 'patterns', 'coins', 'shop-change', 'measure', 'balance', 'calm-coloring', 'free-draw', 'calm-maze', 'dot-to-dot', 'memory', 'warm-up-lines', 'trace-shapes', 'print-upper-lines', 'print-upper-slants', 'print-upper-curves', 'trace-numbers', 'print-lower-c', 'print-lower-down', 'print-lower-humps', 'print-lower-rest', 'letter-partners', 'free-letters', 'cursive-warm-up', 'cursive-lower-1', 'cursive-lower-2', 'cursive-upper', 'cursive-joins', 'firefly-numbers', 'leaf-sort', 'shell-sort', 'tide-pool-count', 'color-hunt', 'word-family', 'sight-pop', 'sight-memory', 'big-blocks', 'compound-words', 'build-house', 'my-room', 'pattern-quilt', 'season-tree', 'jigsaw', 'xylophone', 'sound-match', 'rhythm', 'breathing', 'letter-leaves', 'shape-walk', 'rhyme-basket', 'first-sound-hunt', 'scavenger-list', 'season-sort', 'treasure-map', 'sentence-builder', 'spelling-bee', 'write-words', 'my-name', 'greeting-card', 'look-find', 'sound-bench', 'sound-bee', 'slide-sled', 'read-reveal'];
=======
export type ActivityKind = 'decorate' | 'count' | 'presents' | 'maze' | 'coloring' | 'menorah' | 'dreidel' | 'latkes' | 'hanukkah-coloring' | 'kinara' | 'harvest' | 'pattern' | 'ornament-hunt' | 'wreath-walk' | 'gelt-hunt' | 'dreidel-letters' | 'harvest-walk' | 'corn-for-each' | 'trim-tree' | 'gingerbread' | 'hanukkah-window' | 'kwanzaa-table' | 'snow-friend' | 'sticker-scene' | 'find-letter' | 'spin-blocks' | 'letter-wheel' | 'picture-word' | 'missing-letter' | 'holiday-words' | 'letter-pairs' | 'letter-tiles' | 'letter-dice' | 'letter-sounds' | 'first-sound' | 'abc-train' | 'rhyme-time' | 'syllable-clap' | 'blend-it' | 'count-tap' | 'match-amount' | 'ten-frame' | 'hop-in' | 'fly-away' | 'more-or-less' | 'quick-look' | 'make-ten' | 'number-line' | 'missing-number' | 'hungry-fish' | 'order-numbers' | 'skip-count' | 'shape-hunt' | 'shape-sort' | 'patterns' | 'coins' | 'shop-change' | 'measure' | 'balance' | 'calm-coloring' | 'free-draw' | 'calm-maze' | 'dot-to-dot' | 'memory' | 'warm-up-lines' | 'trace-shapes' | 'print-upper-lines' | 'print-upper-slants' | 'print-upper-curves' | 'trace-numbers' | 'print-lower-c' | 'print-lower-down' | 'print-lower-humps' | 'print-lower-rest' | 'letter-partners' | 'free-letters' | 'cursive-warm-up' | 'cursive-lower-1' | 'cursive-lower-2' | 'cursive-upper' | 'cursive-joins' | 'firefly-numbers' | 'leaf-sort' | 'shell-sort' | 'tide-pool-count' | 'color-hunt' | 'word-family' | 'sight-pop' | 'sight-memory' | 'big-blocks' | 'compound-words' | 'build-house' | 'my-room' | 'pattern-quilt' | 'season-tree' | 'jigsaw' | 'xylophone' | 'sound-match' | 'rhythm' | 'breathing' | 'letter-leaves' | 'shape-walk' | 'rhyme-basket' | 'first-sound-hunt' | 'scavenger-list' | 'season-sort' | 'treasure-map' | 'sentence-builder' | 'spelling-bee' | 'write-words' | 'my-name' | 'greeting-card' | 'look-find' | 'hush-song';
export const ACTIVITY_KINDS: readonly ActivityKind[] = ['decorate', 'count', 'presents', 'maze', 'coloring', 'menorah', 'dreidel', 'latkes', 'hanukkah-coloring', 'kinara', 'harvest', 'pattern', 'ornament-hunt', 'wreath-walk', 'gelt-hunt', 'dreidel-letters', 'harvest-walk', 'corn-for-each', 'trim-tree', 'gingerbread', 'hanukkah-window', 'kwanzaa-table', 'snow-friend', 'sticker-scene', 'find-letter', 'spin-blocks', 'letter-wheel', 'picture-word', 'missing-letter', 'holiday-words', 'letter-pairs', 'letter-tiles', 'letter-dice', 'letter-sounds', 'first-sound', 'abc-train', 'rhyme-time', 'syllable-clap', 'blend-it', 'count-tap', 'match-amount', 'ten-frame', 'hop-in', 'fly-away', 'more-or-less', 'quick-look', 'make-ten', 'number-line', 'missing-number', 'hungry-fish', 'order-numbers', 'skip-count', 'shape-hunt', 'shape-sort', 'patterns', 'coins', 'shop-change', 'measure', 'balance', 'calm-coloring', 'free-draw', 'calm-maze', 'dot-to-dot', 'memory', 'warm-up-lines', 'trace-shapes', 'print-upper-lines', 'print-upper-slants', 'print-upper-curves', 'trace-numbers', 'print-lower-c', 'print-lower-down', 'print-lower-humps', 'print-lower-rest', 'letter-partners', 'free-letters', 'cursive-warm-up', 'cursive-lower-1', 'cursive-lower-2', 'cursive-upper', 'cursive-joins', 'firefly-numbers', 'leaf-sort', 'shell-sort', 'tide-pool-count', 'color-hunt', 'word-family', 'sight-pop', 'sight-memory', 'big-blocks', 'compound-words', 'build-house', 'my-room', 'pattern-quilt', 'season-tree', 'jigsaw', 'xylophone', 'sound-match', 'rhythm', 'breathing', 'letter-leaves', 'shape-walk', 'rhyme-basket', 'first-sound-hunt', 'scavenger-list', 'season-sort', 'treasure-map', 'sentence-builder', 'spelling-bee', 'write-words', 'my-name', 'greeting-card', 'look-find', 'hush-song'];
>>>>>>> origin/dev

/**
 * A spot's picture sign (WorldScene draws it): a round disc of radius `r` with
 * the sticker's art, and the star the game gives pinned to its corner. Spots
 * are placed so discs keep clear of each other and of the home door.
 */
/** A game's round sign. The pale star pins to its top right corner; its game kind's badge (icon family) sits at the bottom left. */
export const SPOT_SIGN = { size: 132, r: 58, art: 86, pin: { dx: 44, dy: -44, scale: 0.36 }, badge: { dx: -40, dy: 40, r: 23 } } as const;

/**
 * A place in a world where an activity starts. Finishing it gives a star, the
 * activity's sticker, and a little surprise in the world (decorations pop in).
 */
export interface ActivitySpot {
  /** Lowercase words joined by "-"; saved on the device as "<worldId>/<id>". */
  id: string;
  /** Where the spot's picture sign floats, in design pixels. */
  x: number;
  y: number;
  /**
   * Where the guide stands to start it, and waits after the game: beside the
   * sign, so the middle of every sign, arrow and the door home stays free to tap.
   */
  standAt: { x: number; y: number };
  sticker: StickerArt;
  /** The activity this spot opens. Without one, tapping the star finishes it (placeholder spots). */
  kind?: ActivityKind;
  /** Decorations that appear in the world once this activity is finished. */
  surprise: readonly Prop[];
}

/**
 * A zone is one screen of a world (docs/plan/activities.md section 2). The
 * first zone is the world itself; up to three more sit to the right, joined by
 * a path with an arrow sign at the screen's edge. Each zone keeps 3 to 6 spots.
 */
export interface ZoneDef {
  /** Lowercase words joined by "-" (the first zone is "main"). */
  id: string;
  sky: number;
  ground: number;
  hill?: number;
  snow?: boolean;
  night?: boolean;
  props: readonly Prop[];
  activities: readonly ActivitySpot[];
  /** Said when Nubbin walks into this zone. */
  arriveLine: string;
  /**
   * A reading medallion on a post (bottom centre, design pixels): tapping it
   * walks Nubbin back to the world's first zone (the Letter Garden's Reading Cabin, PANT-2636).
   */
  medallion?: { x: number; y: number };
}

/** Most zones a world can have (the first one included). */
export const MAX_ZONES = 5;

export interface WorldDef {
  id: string;
  /** Colors from the default palette (docs/art/palette.json). */
  sky: number;
  ground: number;
  /** The back hill; the default look's dark grass when not set. */
  hill?: number;
  /** Snowflakes drift down. */
  snow?: boolean;
  /** A night sky: a moon and little stars instead of the sun and clouds. */
  night?: boolean;
  /** Glow behind this world's door in the hub (its door position is in places.ts), so worlds read by color, not words. */
  door: number;
  props: readonly Prop[];
  /** 3 to 6 activity spots (README Structure). */
  activities: readonly ActivitySpot[];
  /** Spoken lines (content/lines ids). */
  arriveLine: string;
  /** A new star was earned here. */
  starLine: string;
  /** Tapping a star that was already earned. */
  againLine: string;
  /** Every star in this world is found. */
  allDoneLine: string;
  /** More screens to the right of the first, in walking order (at most MAX_ZONES - 1). */
  zones?: readonly ZoneDef[];
}

/** Every zone of a world, the world's own first screen included. */
export function zonesOf(w: WorldDef): ZoneDef[] {
  const { sky, ground, hill, snow, night, props, activities, arriveLine } = w;
  return [{ id: 'main', sky, ground, hill, snow, night, props, activities, arriveLine }, ...(w.zones ?? [])];
}

/** Every activity in a world, zone by zone (stars, stickers and "all done" count these). */
export function allActivities(w: WorldDef): ActivitySpot[] {
  return zonesOf(w).flatMap((z) => z.activities);
}

/** The line ids a world names as data (so the line tests can check them). */
export function worldLines(w: WorldDef): string[] {
  return [w.arriveLine, w.starLine, w.againLine, w.allDoneLine, ...(w.zones ?? []).map((z) => z.arriveLine)];
}

/** The hub uses the same default look as every world. */
export const HUB = {
  sky: Palette.sky,
  ground: Palette.grass,
  props: [
    { art: 'tree', x: 50, y: 470, scale: 0.7 },
    { art: 'tree', x: 1080, y: 455, scale: 0.75 },
    { art: 'bush', x: 330, y: 470 },
    { art: 'bush', x: 700, y: 462, scale: 0.8 },
    { art: 'flower', x: 250, y: 760 },
    { art: 'flower', x: 290, y: 775, scale: 0.8 },
    { art: 'flower', x: 1060, y: 770 },
    { art: 'flower', x: 600, y: 790, scale: 0.9 },
    // Learning Lane, the hub's second screen (doors in src/core/places.ts).
    { art: 'tree', x: 2310, y: 460, scale: 0.7 },
    { art: 'flower', x: 1420, y: 770 },
    { art: 'flower', x: 1700, y: 790, scale: 0.85 },
    { art: 'flower', x: 1990, y: 765 },
    { art: 'flower', x: 2280, y: 785, scale: 0.9 },
  ] satisfies Prop[],
} as const;

/**
 * Worlds reachable from the hub: the Letter Garden and the holiday worlds.
 * Holiday facts and words are checked and listed in docs/sources.md.
 */
export const WORLDS: readonly WorldDef[] = [
  {
    // The Letter Garden (spelling, PANT-1548): letters grow on flowers. It took the first door, where the stub world was.
    id: 'letters',
    sky: Palette.sky,
    ground: Palette.grassLight,
    door: Palette.coral,
    props: [
      { art: 'tree', x: 1080, y: 470, scale: 0.7 },
      { art: 'bush', x: 250, y: 470, scale: 0.7 },
      { art: 'flower', x: 1110, y: 790, scale: 0.9 },
    ],
    // The Reading Cabin (PANT-2636, docs/plan/phonics-core.md section 3): the first zone, so reading is the first
    // thing a child walks into. The Sound Bench is the big one in the middle; the 3 companions sit round it.
    // Nubbin starts at about (390, 640), or walks back in at (1010, 690): no star sits behind Nubbin.
    activities: [
      {
        // The Core Call-Out: hear a sound, find it, then blend a word, on the child's own place in the skill tree.
        id: 'sound-bench',
        kind: 'sound-bench',
        x: 620,
        y: 540,
        standAt: { x: 720, y: 640 },
        sticker: 'letter-sound',
        surprise: [
          { art: 'flower', x: 560, y: 790, scale: 0.8 },
          { art: 'flower', x: 700, y: 785 },
        ],
      },
      {
<<<<<<< HEAD
        // C1: the bee says a SATPIN sound, tap its flower.
        id: 'sound-bee',
        kind: 'sound-bee',
        x: 380,
        y: 500,
        standAt: { x: 290, y: 600 },
        sticker: 'bee',
        surprise: [{ art: 'flower', x: 330, y: 480, scale: 0.7 }],
      },
      {
        // C2: drag the sled along the word, then tap its picture (the sign shows stepping stones: the sled picture is the maze's).
        id: 'slide-sled',
        kind: 'slide-sled',
        x: 420,
        y: 710,
        standAt: { x: 300, y: 750 },
        sticker: 'stepping-stones',
        surprise: [{ art: 'bush', x: 760, y: 470, scale: 0.6 }],
      },
      {
        // C3: slide under the word and the picture paints in.
        id: 'read-reveal',
        kind: 'read-reveal',
        x: 880,
        y: 580,
        standAt: { x: 1000, y: 670 },
        sticker: 'magnifier',
        surprise: [{ art: 'flower', x: 900, y: 470, scale: 0.7 }],
=======
        // Sleepy Owlet's Hush-Song (PANT-2637, docs/plan/phonics-core.md §4): a sound hunt in the dusk pine woods.
        // For now it opens from Sprout Patch's window; it moves to the Reading Cabin's back door with PANT-2636.
        id: 'hush-song',
        kind: 'hush-song',
        x: 330,
        y: 500,
        standAt: { x: 420, y: 620 },
        sticker: 'owlet-nest',
        surprise: [{ art: 'flower', x: 250, y: 470, scale: 0.8 }],
>>>>>>> origin/dev
      },
    ],
    arriveLine: 'worlds.letters.arrive',
    starLine: 'worlds.letters.star',
    againLine: 'worlds.letters.again',
    allDoneLine: 'worlds.letters.all',
    zones: [
      {
        // Sprout Patch (the second zone since PANT-2636): letters and their sounds. The medallion by the way back
        // walks Nubbin to the Reading Cabin. Spots keep clear of the back sign (bottom left).
        id: 'sprout-patch',
        sky: Palette.sky,
        ground: Palette.grassLight,
        props: [
          { art: 'tree', x: 1060, y: 470, scale: 0.85 },
          { art: 'bush', x: 420, y: 466 },
          { art: 'flower', x: 120, y: 790 },
          { art: 'flower', x: 470, y: 790, scale: 0.8 },
          { art: 'flower', x: 1110, y: 785, scale: 0.9 },
        ],
        activities: [
          {
            id: 'find-letter',
            kind: 'find-letter',
            x: 190,
            y: 690,
            standAt: { x: 300, y: 730 },
            sticker: 'letter-flower',
            surprise: [
              { art: 'flower', x: 160, y: 560, scale: 0.9 },
              { art: 'flower', x: 200, y: 575 },
            ],
          },
          {
            // SP-02.
            id: 'letter-pairs',
            kind: 'letter-pairs',
            x: 560,
            y: 520,
            standAt: { x: 460, y: 640 },
            sticker: 'letter-pair-tiles',
            surprise: [{ art: 'flower', x: 640, y: 480, scale: 0.8 }],
          },
          {
            // SP-03.
            id: 'letter-sounds',
            kind: 'letter-sounds',
            x: 800,
            y: 540,
            standAt: { x: 700, y: 650 },
            sticker: 'letter-sound',
            surprise: [{ art: 'flower', x: 860, y: 480, scale: 0.8 }],
          },
          {
            // SP-05.
            id: 'abc-train',
            kind: 'abc-train',
            x: 1040,
            y: 580,
            standAt: { x: 940, y: 660 },
            sticker: 'train',
            surprise: [{ art: 'bush', x: 300, y: 470, scale: 0.7 }],
          },
          {
            // Look and find (SP-24, story W10): find the named things in one busy meadow picture.
            id: 'look-find',
            kind: 'look-find',
            x: 620,
            y: 700,
            standAt: { x: 520, y: 740 },
            sticker: 'look-find',
            surprise: [
              { art: 'flower', x: 560, y: 790, scale: 0.8 },
              { art: 'flower', x: 700, y: 780 },
            ],
          },
        ],
        arriveLine: 'letters.zone.sprout-patch',
        medallion: { x: 280, y: 600 },
      },
      {
        // Block Bridge: spelling with blocks. Spots stay clear of the back sign (bottom left) where Nubbin walks in.
        id: 'block-bridge',
        sky: Palette.sky,
        ground: Palette.grassLight,
        hill: Palette.grassDark,
        props: [
          { art: 'tree', x: 1060, y: 470, scale: 0.7 },
          { art: 'bush', x: 130, y: 470, scale: 0.8 },
          { art: 'flower', x: 1100, y: 790, scale: 0.8 },
        ],
        activities: [
          {
            id: 'spin-blocks',
            kind: 'spin-blocks',
            x: 470,
            y: 640,
            standAt: { x: 370, y: 720 },
            sticker: 'letter-block',
            surprise: [{ art: 'bush', x: 640, y: 470, scale: 0.8 }],
          },
          {
            id: 'letter-wheel',
            kind: 'letter-wheel',
            x: 820,
            y: 620,
            standAt: { x: 710, y: 710 },
            sticker: 'letter-wheel',
            surprise: [
              { art: 'flower', x: 700, y: 790, scale: 0.9 },
              { art: 'flower', x: 740, y: 780 },
            ],
          },
          {
            id: 'holiday-words',
            kind: 'holiday-words',
            x: 640,
            y: 500,
            standAt: { x: 735, y: 600 },
            sticker: 'holiday-block',
            surprise: [{ art: 'present', x: 460, y: 470, scale: 0.6 }],
          },
          {
            // Letter tiles (SP-22, story W10): drag the word's letter tiles into their slots.
            id: 'letter-tiles',
            kind: 'letter-tiles',
            x: 240,
            y: 730,
            standAt: { x: 150, y: 645 },
            sticker: 'letter-tiles',
            surprise: [{ art: 'flower', x: 170, y: 560, scale: 0.8 }],
          },
          {
            // Letter dice (SP-23, story W10): tap the rolled die that shows the letter Nubbin names.
            id: 'letter-dice',
            kind: 'letter-dice',
            x: 330,
            y: 520,
            standAt: { x: 430, y: 560 },
            sticker: 'letter-dice',
            surprise: [{ art: 'flower', x: 250, y: 470, scale: 0.7 }],
          },
          {
            // Bigger words (SP-17, story K11): spin blocks with 4 and 5 letters.
            id: 'big-blocks',
            kind: 'big-blocks',
            x: 940,
            y: 720,
            standAt: { x: 1030, y: 640 },
            sticker: 'big-block',
            surprise: [{ art: 'bush', x: 900, y: 470, scale: 0.6 }],
          },
        ],
        arriveLine: 'letters.zone.block-bridge',
      },
      {
        // Picture Pond: pictures and the sounds in their words. Six spots in two rows, clear of the back sign.
        id: 'picture-pond',
        sky: Palette.sky,
        ground: Palette.grassLight,
        hill: Palette.blue,
        props: [
          { art: 'bush', x: 1080, y: 470, scale: 0.7 },
          { art: 'flower', x: 1100, y: 790, scale: 0.8 },
        ],
        activities: [
          {
            id: 'picture-word',
            kind: 'picture-word',
            x: 300,
            y: 520,
            standAt: { x: 200, y: 610 },
            sticker: 'frog',
            surprise: [{ art: 'tree', x: 820, y: 455, scale: 0.6 }],
          },
          {
            id: 'missing-letter',
            kind: 'missing-letter',
            x: 560,
            y: 510,
            standAt: { x: 460, y: 600 },
            sticker: 'bubble-letter',
            surprise: [
              { art: 'flower', x: 880, y: 560, scale: 0.8 },
              { art: 'flower', x: 920, y: 570 },
            ],
          },
          {
            // SP-04.
            id: 'first-sound',
            kind: 'first-sound',
            x: 820,
            y: 520,
            standAt: { x: 720, y: 610 },
            sticker: 'first-sound-apple',
            surprise: [{ art: 'flower', x: 900, y: 470, scale: 0.7 }],
          },
          {
            // SP-10.
            id: 'rhyme-time',
            kind: 'rhyme-time',
            x: 380,
            y: 700,
            standAt: { x: 280, y: 740 },
            sticker: 'drum',
            surprise: [{ art: 'flower', x: 180, y: 480, scale: 0.7 }],
          },
          {
            // SP-15.
            id: 'syllable-clap',
            kind: 'syllable-clap',
            x: 660,
            y: 710,
            standAt: { x: 560, y: 750 },
            sticker: 'drum-sticks',
            surprise: [{ art: 'flower', x: 700, y: 470, scale: 0.7 }],
          },
          {
            // SP-16.
            id: 'blend-it',
            kind: 'blend-it',
            x: 940,
            y: 690,
            standAt: { x: 840, y: 740 },
            sticker: 'robot',
            surprise: [{ art: 'bush', x: 440, y: 470, scale: 0.6 }],
          },
        ],
        arriveLine: 'letters.zone.picture-pond',
      },
      {
        // Word Tree (stories K11 and K9): word families, sight words, word puzzles, sentences and spelling. Six spots, clear of the signs.
        id: 'word-tree',
        sky: Palette.sky,
        ground: Palette.grassLight,
        hill: Palette.leafDark,
        props: [
          { art: 'tree', x: 1080, y: 470, scale: 0.8 },
          { art: 'tree', x: 200, y: 470, scale: 0.6 },
          { art: 'flower', x: 1100, y: 790, scale: 0.8 },
        ],
        activities: [
          {
            id: 'word-family',
            kind: 'word-family',
            x: 360,
            y: 560,
            standAt: { x: 460, y: 640 },
            sticker: 'word-tree',
            surprise: [{ art: 'flower', x: 300, y: 790, scale: 0.8 }],
          },
          {
            id: 'sight-pop',
            kind: 'sight-pop',
            x: 640,
            y: 520,
            standAt: { x: 540, y: 620 },
            sticker: 'bubble-wand',
            surprise: [{ art: 'flower', x: 760, y: 470, scale: 0.7 }],
          },
          {
            id: 'sight-memory',
            kind: 'sight-memory',
            x: 920,
            y: 560,
            standAt: { x: 820, y: 660 },
            sticker: 'card',
            surprise: [{ art: 'bush', x: 980, y: 470, scale: 0.6 }],
          },
          {
            id: 'compound-words',
            kind: 'compound-words',
            x: 640,
            y: 720,
            standAt: { x: 540, y: 740 },
            sticker: 'word-pieces',
            surprise: [{ art: 'flower', x: 480, y: 470, scale: 0.7 }],
          },
          {
            // SP-14 (story K9).
            id: 'sentence-builder',
            kind: 'sentence-builder',
            x: 260,
            y: 700,
            standAt: { x: 360, y: 750 },
            sticker: 'speech-bubble',
            surprise: [{ art: 'bush', x: 160, y: 790, scale: 0.6 }],
          },
          {
            // SP-18 (story K9).
            id: 'spelling-bee',
            kind: 'spelling-bee',
            x: 960,
            y: 710,
            standAt: { x: 860, y: 750 },
            sticker: 'bee-badge',
            surprise: [{ art: 'flower', x: 860, y: 470, scale: 0.7 }],
          },
        ],
        arriveLine: 'letters.zone.word-tree',
      },
    ],
  },
  {
    // Counting Cove (numbers, PANT-1549): a sandy beach by the sea, crabs in the tide pools, frogs and birds by the dock.
    id: 'numbers',
    sky: Palette.sky,
    ground: Palette.potato,
    hill: Palette.blue,
    door: Palette.blue,
    props: [
      { art: 'rock-pool', x: 1040, y: 480, scale: 0.8 },
      { art: 'shell', x: 120, y: 790 },
      { art: 'shell', x: 480, y: 795, scale: 0.8 },
      { art: 'shell', x: 1110, y: 790, scale: 0.9 },
    ],
    // Nubbin starts at about (390, 640): no star sits behind Nubbin, so the first tap always reaches it.
    activities: [
      {
        // MA-01.
        id: 'count-tap',
        kind: 'count-tap',
        x: 190,
        y: 690,
        standAt: { x: 300, y: 730 },
        sticker: 'crab',
        surprise: [{ art: 'shell', x: 260, y: 480, scale: 0.9 }],
      },
      {
        // MA-02.
        id: 'match-amount',
        kind: 'match-amount',
        x: 560,
        y: 520,
        standAt: { x: 460, y: 640 },
        sticker: 'bucket',
        surprise: [{ art: 'shell', x: 700, y: 470, scale: 0.8 }],
      },
      {
        // MA-04.
        id: 'ten-frame',
        kind: 'ten-frame',
        x: 800,
        y: 540,
        standAt: { x: 700, y: 650 },
        sticker: 'ten-boat',
        surprise: [{ art: 'rock-pool', x: 160, y: 470, scale: 0.6 }],
      },
      {
        // MA-10.
        id: 'more-or-less',
        kind: 'more-or-less',
        x: 930,
        y: 700,
        standAt: { x: 830, y: 740 },
        sticker: 'fish-net',
        surprise: [{ art: 'shell', x: 900, y: 475, scale: 0.7 }],
      },
      {
        // MA-03 (PANT-1667).
        id: 'quick-look',
        kind: 'quick-look',
        x: 680,
        y: 700,
        standAt: { x: 590, y: 745 },
        sticker: 'dot-flash',
        surprise: [{ art: 'rock-pool', x: 420, y: 470, scale: 0.5 }],
      },
    ],
    arriveLine: 'worlds.numbers.arrive',
    starLine: 'worlds.numbers.star',
    againLine: 'worlds.numbers.again',
    allDoneLine: 'worlds.numbers.all',
    zones: [
      {
        // Hop Dock. Spots stay clear of the back sign (bottom left) where Nubbin walks in.
        id: 'hop-dock',
        sky: Palette.sky,
        ground: Palette.potato,
        hill: Palette.blue,
        props: [
          { art: 'dock', x: 600, y: 480 },
          { art: 'rock-pool', x: 1060, y: 480, scale: 0.6 },
          { art: 'shell', x: 1100, y: 790, scale: 0.8 },
        ],
        activities: [
          {
            // MA-05.
            id: 'hop-in',
            kind: 'hop-in',
            x: 470,
            y: 640,
            standAt: { x: 370, y: 720 },
            sticker: 'frog-log',
            surprise: [{ art: 'shell', x: 260, y: 470, scale: 0.7 }],
          },
          {
            // MA-06.
            id: 'fly-away',
            kind: 'fly-away',
            x: 820,
            y: 620,
            standAt: { x: 725, y: 710 },
            sticker: 'bird',
            surprise: [{ art: 'shell', x: 860, y: 470, scale: 0.7 }],
          },
          {
            // MA-07 (PANT-1667).
            id: 'make-ten',
            kind: 'make-ten',
            x: 990,
            y: 600,
            standAt: { x: 905, y: 690 },
            sticker: 'apple-basket',
            surprise: [{ art: 'shell', x: 380, y: 480, scale: 0.6 }],
          },
          {
            // MA-20 (PANT-1668): on Hop Dock, next to make ten's balance, because the Shape Shop already has 6 spots.
            id: 'balance',
            kind: 'balance',
            x: 640,
            y: 740,
            standAt: { x: 735, y: 755 },
            sticker: 'weigh-scale',
            surprise: [{ art: 'shell', x: 160, y: 560, scale: 0.6 }],
          },
        ],
        arriveLine: 'cove.zone.hop-dock',
      },
      {
        // Number Pier (PANT-1667): number lines, missing numbers, comparing, ordering and skip counting.
        // Spots stay clear of both arrow signs at the bottom corners, where Nubbin walks in.
        id: 'number-pier',
        sky: Palette.sky,
        ground: Palette.potato,
        hill: Palette.blue,
        props: [
          { art: 'dock', x: 600, y: 470, scale: 0.9 },
          { art: 'rock-pool', x: 110, y: 470, scale: 0.6 },
          { art: 'shell', x: 620, y: 795, scale: 0.8 },
        ],
        activities: [
          {
            // MA-08.
            id: 'number-line',
            kind: 'number-line',
            x: 290,
            y: 560,
            standAt: { x: 190, y: 660 },
            sticker: 'pier',
            surprise: [{ art: 'shell', x: 200, y: 480, scale: 0.6 }],
          },
          {
            // MA-09.
            id: 'missing-number',
            kind: 'missing-number',
            x: 600,
            y: 580,
            standAt: { x: 500, y: 680 },
            sticker: 'number-gap',
            surprise: [{ art: 'shell', x: 480, y: 470, scale: 0.6 }],
          },
          {
            // MA-11.
            id: 'hungry-fish',
            kind: 'hungry-fish',
            x: 900,
            y: 560,
            standAt: { x: 800, y: 660 },
            sticker: 'hungry-fish',
            surprise: [{ art: 'rock-pool', x: 1060, y: 470, scale: 0.6 }],
          },
          {
            // MA-12.
            id: 'order-numbers',
            kind: 'order-numbers',
            x: 430,
            y: 730,
            standAt: { x: 340, y: 740 },
            sticker: 'number-steps',
            surprise: [{ art: 'shell', x: 740, y: 480, scale: 0.6 }],
          },
          {
            // MA-16.
            id: 'skip-count',
            kind: 'skip-count',
            x: 790,
            y: 730,
            standAt: { x: 700, y: 745 },
            sticker: 'skip-stones',
            surprise: [{ art: 'shell', x: 960, y: 790, scale: 0.7 }],
          },
        ],
        arriveLine: 'cove.zone.number-pier',
      },
      {
        // Shape Shop (PANT-1668): shapes, patterns, coins and measuring at a seaside stall.
        // Spots stay clear of the back sign at the bottom left, where Nubbin walks in.
        id: 'shape-shop',
        sky: Palette.sky,
        ground: Palette.potato,
        hill: Palette.blue,
        props: [
          { art: 'shop-stall', x: 600, y: 450, scale: 0.8 },
          { art: 'rock-pool', x: 1060, y: 480, scale: 0.6 },
          { art: 'shell', x: 1100, y: 790, scale: 0.8 },
        ],
        activities: [
          {
            // MA-13.
            id: 'shape-hunt',
            kind: 'shape-hunt',
            x: 260,
            y: 560,
            standAt: { x: 160, y: 660 },
            sticker: 'shop-awning',
            surprise: [{ art: 'shell', x: 160, y: 480, scale: 0.6 }],
          },
          {
            // MA-14.
            id: 'shape-sort',
            kind: 'shape-sort',
            x: 870,
            y: 560,
            standAt: { x: 770, y: 660 },
            sticker: 'sorter-box',
            surprise: [{ art: 'shell', x: 960, y: 470, scale: 0.6 }],
          },
          {
            // MA-15.
            id: 'patterns',
            kind: 'patterns',
            x: 560,
            y: 620,
            standAt: { x: 470, y: 700 },
            sticker: 'bead-string',
            surprise: [{ art: 'shell', x: 360, y: 470, scale: 0.6 }],
          },
          {
            // MA-17.
            id: 'coins',
            kind: 'coins',
            x: 330,
            y: 730,
            standAt: { x: 230, y: 745 },
            sticker: 'coin-purse',
            surprise: [{ art: 'rock-pool', x: 820, y: 470, scale: 0.5 }],
          },
          {
            // MA-18.
            id: 'shop-change',
            kind: 'shop-change',
            x: 650,
            y: 750,
            standAt: { x: 750, y: 755 },
            sticker: 'shop-bell',
            surprise: [{ art: 'shell', x: 760, y: 480, scale: 0.6 }],
          },
          {
            // MA-19.
            id: 'measure',
            kind: 'measure',
            x: 940,
            y: 710,
            standAt: { x: 850, y: 745 },
            sticker: 'ruler-ribbon',
            surprise: [{ art: 'shell', x: 480, y: 790, scale: 0.7 }],
          },
        ],
        arriveLine: 'cove.zone.shape-shop',
      },
    ],
  },
  {
    // Maker Barn (PANT-1670, story K16): the Workbench, a warm wooden barn floor for building and making things.
    id: 'maker',
    sky: Palette.harvestSky,
    ground: Palette.earth,
    hill: Palette.earthDark,
    door: Palette.wood,
    props: [
      { art: 'workbench', x: 230, y: 480 },
      { art: 'fence', x: 1050, y: 480, scale: 0.8 },
      { art: 'flower', x: 400, y: 795 },
      { art: 'flower', x: 1110, y: 790, scale: 0.9 },
    ],
    // Nubbin starts at about (390, 640): no star sits behind Nubbin.
    activities: [
      {
        // BD-06.
        id: 'build-house',
        kind: 'build-house',
        x: 560,
        y: 520,
        standAt: { x: 460, y: 640 },
        sticker: 'block-house',
        surprise: [{ art: 'window-house', x: 640, y: 470, scale: 0.6 }],
      },
      {
        // BD-07.
        id: 'my-room',
        kind: 'my-room',
        x: 800,
        y: 600,
        standAt: { x: 700, y: 700 },
        sticker: 'my-room',
        surprise: [{ art: 'lamp-post', x: 880, y: 470, scale: 0.6 }],
      },
      {
        // BD-09.
        id: 'pattern-quilt',
        kind: 'pattern-quilt',
        x: 1000,
        y: 680,
        standAt: { x: 900, y: 730 },
        sticker: 'quilt',
        surprise: [{ art: 'flower', x: 760, y: 800, scale: 0.8 }],
      },
    ],
    arriveLine: 'worlds.maker.arrive',
    starLine: 'worlds.maker.star',
    againLine: 'worlds.maker.again',
    allDoneLine: 'worlds.maker.all',
  },
  {
    // Cloud Meadow (calm, PANT-1550): Crayon Hill, a soft lilac hill under a pale sky, for coloring, drawing and quiet puzzles.
    id: 'calm',
    sky: Palette.portalLight,
    ground: Palette.grassLight,
    hill: Palette.lilac,
    door: Palette.portal,
    props: [
      { art: 'tree', x: 1090, y: 470, scale: 0.8 },
      { art: 'bush', x: 110, y: 480, scale: 0.8 },
      { art: 'flower', x: 400, y: 795 },
      { art: 'flower', x: 1110, y: 790, scale: 0.9 },
    ],
    // Nubbin starts at about (390, 640): no star sits behind Nubbin, so the first tap always reaches it.
    activities: [
      {
        // CA-01.
        id: 'coloring',
        kind: 'calm-coloring',
        x: 190,
        y: 690,
        standAt: { x: 300, y: 730 },
        sticker: 'crayon-box',
        surprise: [{ art: 'flower', x: 260, y: 480, scale: 0.8 }],
      },
      {
        // CA-02.
        id: 'free-draw',
        kind: 'free-draw',
        x: 520,
        y: 520,
        standAt: { x: 420, y: 640 },
        sticker: 'paintbrush',
        surprise: [{ art: 'flower', x: 660, y: 470, scale: 0.7 }],
      },
      {
        // CA-03.
        id: 'mazes',
        kind: 'calm-maze',
        x: 760,
        y: 540,
        standAt: { x: 660, y: 650 },
        sticker: 'maze',
        surprise: [{ art: 'bush', x: 880, y: 470, scale: 0.6 }],
      },
      {
        // CA-04.
        id: 'dot-to-dot',
        kind: 'dot-to-dot',
        x: 930,
        y: 700,
        standAt: { x: 830, y: 740 },
        sticker: 'dot-picture',
        surprise: [{ art: 'flower', x: 760, y: 800, scale: 0.8 }],
      },
      {
        // CA-09.
        id: 'memory',
        kind: 'memory',
        x: 1000,
        y: 540,
        standAt: { x: 900, y: 650 },
        sticker: 'cards',
        surprise: [{ art: 'tree', x: 420, y: 470, scale: 0.6 }],
      },
      {
        // CA-10.
        id: 'jigsaw',
        kind: 'jigsaw',
        x: 290,
        y: 520,
        standAt: { x: 390, y: 640 },
        sticker: 'puzzle-piece',
        surprise: [{ art: 'bush', x: 560, y: 470, scale: 0.6 }],
      },
    ],
    arriveLine: 'worlds.calm.arrive',
    starLine: 'worlds.calm.star',
    againLine: 'worlds.calm.again',
    allDoneLine: 'worlds.calm.all',
    zones: [
      {
        // Music Pond (story K18, PANT-1671): notes, sounds, drums and slow breaths by a still pond. Spots stay clear of the back sign.
        id: 'music-pond',
        sky: Palette.portalLight,
        ground: Palette.grassLight,
        hill: Palette.blue,
        props: [
          { art: 'bush', x: 280, y: 480, scale: 0.8 },
          { art: 'tree', x: 1080, y: 470, scale: 0.7 },
          { art: 'flower', x: 1100, y: 790, scale: 0.8 },
        ],
        activities: [
          {
            // CA-05.
            id: 'xylophone',
            kind: 'xylophone',
            x: 470,
            y: 640,
            standAt: { x: 370, y: 720 },
            sticker: 'xylophone',
            surprise: [{ art: 'flower', x: 640, y: 470, scale: 0.8 }],
          },
          {
            // CA-06.
            id: 'sound-match',
            kind: 'sound-match',
            x: 820,
            y: 620,
            standAt: { x: 710, y: 710 },
            sticker: 'ear',
            surprise: [{ art: 'flower', x: 700, y: 790, scale: 0.9 }],
          },
          {
            // CA-07.
            id: 'rhythm',
            kind: 'rhythm',
            x: 640,
            y: 500,
            standAt: { x: 735, y: 600 },
            sticker: 'frog-drum',
            surprise: [{ art: 'bush', x: 440, y: 470, scale: 0.6 }],
          },
          {
            // CA-08. Also opened by the cloud button on the hub (HubScene).
            id: 'breathing',
            kind: 'breathing',
            x: 940,
            y: 720,
            standAt: { x: 1030, y: 640 },
            sticker: 'breath-cloud',
            surprise: [{ art: 'flower', x: 900, y: 470, scale: 0.6 }],
          },
        ],
        arriveLine: 'calm.zone.music-pond',
      },
    ],
  },
  {
    // Doodle Path (writing, PANT-1661): Big Letters, a lilac path under a clear sky, where lines and shapes become letters and numbers.
    id: 'writing',
    sky: Palette.sky,
    ground: Palette.grass,
    hill: Palette.lilac,
    door: Palette.lilac,
    props: [
      { art: 'tree', x: 1100, y: 470, scale: 0.7 },
      { art: 'bush', x: 90, y: 480, scale: 0.7 },
      { art: 'flower', x: 420, y: 800 },
      { art: 'flower', x: 1080, y: 790, scale: 0.8 },
    ],
    // Nubbin starts at about (390, 640): no star sits behind Nubbin, so the first tap always reaches it.
    activities: [
      {
        // WR-01.
        id: 'warm-up-lines',
        kind: 'warm-up-lines',
        x: 190,
        y: 690,
        standAt: { x: 300, y: 730 },
        sticker: 'trace-zigzag',
        surprise: [{ art: 'flower', x: 250, y: 480, scale: 0.8 }],
      },
      {
        // WR-02.
        id: 'trace-shapes',
        kind: 'trace-shapes',
        x: 272,
        y: 520,
        standAt: { x: 372, y: 630 },
        sticker: 'trace-triangle',
        surprise: [{ art: 'bush', x: 340, y: 470, scale: 0.6 }],
      },
      {
        // WR-03.
        id: 'print-upper-lines',
        kind: 'print-upper-lines',
        x: 560,
        y: 520,
        standAt: { x: 460, y: 640 },
        sticker: 'trace-big-e',
        surprise: [{ art: 'flower', x: 680, y: 470, scale: 0.7 }],
      },
      {
        // WR-04.
        id: 'print-upper-slants',
        kind: 'print-upper-slants',
        x: 780,
        y: 540,
        standAt: { x: 680, y: 650 },
        sticker: 'trace-big-a',
        surprise: [{ art: 'tree', x: 880, y: 470, scale: 0.5 }],
      },
      {
        // WR-05.
        id: 'print-upper-curves',
        kind: 'print-upper-curves',
        x: 1000,
        y: 540,
        standAt: { x: 900, y: 650 },
        sticker: 'trace-big-d',
        surprise: [{ art: 'flower', x: 960, y: 470, scale: 0.7 }],
      },
      {
        // WR-06.
        id: 'trace-numbers',
        kind: 'trace-numbers',
        x: 930,
        y: 710,
        standAt: { x: 830, y: 745 },
        sticker: 'trace-two',
        surprise: [{ art: 'flower', x: 740, y: 800, scale: 0.8 }],
      },
    ],
    arriveLine: 'worlds.writing.arrive',
    starLine: 'worlds.writing.star',
    againLine: 'worlds.writing.again',
    allDoneLine: 'worlds.writing.all',
    // Plan order: Big Letters, Little Letters, Loop Lane (cursive, K8), Paper Porch. Zone order is not saved
    // (progress keys are "<world>/<activity>"), so Loop Lane went in before Paper Porch with no migration.
    zones: [
      {
        // Little Letters (PANT-1664): small letters on their lines. Spots stay clear of the back sign (bottom left) where Nubbin
        // walks in, and of (600, 700), where this zone's peek-a-boo critter hides.
        // The end stars sit 120 px in from where Nubbin walks in (x 170 and 1010), so Nubbin never covers one.
        id: 'little-letters',
        sky: Palette.sky,
        ground: Palette.grassLight,
        hill: Palette.portal,
        props: [
          { art: 'fence', x: 160, y: 480, scale: 0.6 },
          { art: 'bush', x: 1090, y: 480, scale: 0.7 },
          { art: 'flower', x: 360, y: 800, scale: 0.8 },
          { art: 'flower', x: 1100, y: 790, scale: 0.8 },
        ],
        activities: [
          {
            // WR-07.
            id: 'print-lower-c',
            kind: 'print-lower-c',
            x: 290,
            y: 540,
            standAt: { x: 190, y: 650 },
            sticker: 'trace-small-a',
            surprise: [{ art: 'flower', x: 300, y: 450, scale: 0.7 }],
          },
          {
            // WR-08.
            id: 'print-lower-down',
            kind: 'print-lower-down',
            x: 490,
            y: 520,
            standAt: { x: 390, y: 640 },
            sticker: 'trace-small-t',
            surprise: [{ art: 'bush', x: 560, y: 470, scale: 0.6 }],
          },
          {
            // WR-09.
            id: 'print-lower-humps',
            kind: 'print-lower-humps',
            x: 690,
            y: 540,
            standAt: { x: 790, y: 640 },
            sticker: 'trace-small-n',
            surprise: [{ art: 'flower', x: 780, y: 470, scale: 0.7 }],
          },
          {
            // WR-10.
            id: 'print-lower-rest',
            kind: 'print-lower-rest',
            x: 890,
            y: 540,
            standAt: { x: 790, y: 650 },
            sticker: 'trace-small-e',
            surprise: [{ art: 'tree', x: 980, y: 470, scale: 0.5 }],
          },
          {
            // WR-11.
            id: 'letter-partners',
            kind: 'letter-partners',
            x: 850,
            y: 700,
            standAt: { x: 760, y: 745 },
            sticker: 'trace-big-small',
            surprise: [{ art: 'flower', x: 560, y: 800, scale: 0.8 }],
          },
        ],
        arriveLine: 'writing.zone.little-letters',
      },
      {
        // Loop Lane (PANT-1665): cursive, drawn from our own content/letters/cursive.json. The same layout rules as
        // Little Letters: clear of the back sign (bottom left) and of (600, 700), where the zone's critter hides.
        id: 'loop-lane',
        sky: Palette.portalLight,
        ground: Palette.grassLight,
        hill: Palette.lilac,
        props: [
          { art: 'bush', x: 150, y: 480, scale: 0.7 },
          { art: 'fence', x: 1080, y: 480, scale: 0.6 },
          { art: 'flower', x: 380, y: 800, scale: 0.8 },
          { art: 'flower', x: 1100, y: 790, scale: 0.8 },
        ],
        activities: [
          {
            // WR-13.
            id: 'cursive-warm-up',
            kind: 'cursive-warm-up',
            x: 290,
            y: 540,
            standAt: { x: 190, y: 650 },
            sticker: 'trace-loops',
            surprise: [{ art: 'flower', x: 300, y: 450, scale: 0.7 }],
          },
          {
            // WR-14.
            id: 'cursive-lower-1',
            kind: 'cursive-lower-1',
            x: 490,
            y: 520,
            standAt: { x: 390, y: 640 },
            sticker: 'trace-cursive-u',
            surprise: [{ art: 'bush', x: 560, y: 470, scale: 0.6 }],
          },
          {
            // WR-15.
            id: 'cursive-lower-2',
            kind: 'cursive-lower-2',
            x: 690,
            y: 540,
            standAt: { x: 790, y: 640 },
            sticker: 'trace-cursive-a',
            surprise: [{ art: 'flower', x: 780, y: 470, scale: 0.7 }],
          },
          {
            // WR-16.
            id: 'cursive-upper',
            kind: 'cursive-upper',
            x: 890,
            y: 540,
            standAt: { x: 790, y: 650 },
            sticker: 'trace-cursive-c',
            surprise: [{ art: 'tree', x: 980, y: 470, scale: 0.5 }],
          },
          {
            // WR-17.
            id: 'cursive-joins',
            kind: 'cursive-joins',
            x: 850,
            y: 700,
            standAt: { x: 760, y: 745 },
            sticker: 'trace-cursive-join',
            surprise: [{ art: 'flower', x: 560, y: 800, scale: 0.8 }],
          },
        ],
        arriveLine: 'writing.zone.loop-lane',
      },
      {
        // Paper Porch (PANT-1664): writing with no model: WR-12, and K9's words, name and card (WR-18 to WR-20).
        id: 'paper-porch',
        sky: Palette.sky,
        ground: Palette.potato,
        hill: Palette.lilac,
        props: [
          { art: 'fence', x: 300, y: 480, scale: 0.6 },
          { art: 'fence', x: 880, y: 480, scale: 0.6 },
          { art: 'lamp-post', x: 1060, y: 480, scale: 0.6 },
          { art: 'flower', x: 420, y: 800, scale: 0.8 },
        ],
        activities: [
          {
            // WR-12.
            id: 'free-letters',
            kind: 'free-letters',
            x: 590,
            y: 560,
            standAt: { x: 490, y: 670 },
            sticker: 'pencil',
            surprise: [{ art: 'flower', x: 700, y: 470, scale: 0.7 }],
          },
          {
            // WR-18.
            id: 'write-words',
            kind: 'write-words',
            x: 280,
            y: 600,
            standAt: { x: 380, y: 700 },
            sticker: 'notebook',
            surprise: [{ art: 'flower', x: 180, y: 790, scale: 0.7 }],
          },
          {
            // WR-19: the child's own name, kept on the device.
            id: 'my-name',
            kind: 'my-name',
            x: 900,
            y: 600,
            standAt: { x: 800, y: 700 },
            sticker: 'name-sign',
            surprise: [{ art: 'bush', x: 760, y: 480, scale: 0.6 }],
          },
          {
            // WR-20: saving a copy outside the app is behind the grown-up gate.
            id: 'greeting-card',
            kind: 'greeting-card',
            x: 620,
            y: 730,
            standAt: { x: 520, y: 760 },
            sticker: 'card-envelope',
            surprise: [{ art: 'flower', x: 980, y: 790, scale: 0.7 }],
          },
        ],
        arriveLine: 'writing.zone.paper-porch',
      },
    ],
  },
  {
    id: 'christmas',
    sky: Palette.winterSky,
    ground: Palette.snow,
    hill: Palette.snowShade,
    snow: true,
    door: Palette.berry,
    props: [
      { art: 'fir-tree', x: 1060, y: 470, scale: 0.42 },
      { art: 'fir-tree', x: 460, y: 455, scale: 0.3 },
      { art: 'fir-tree', x: 300, y: 450, scale: 0.24 },
    ],
    activities: [
      {
        id: 'tree',
        kind: 'decorate',
        x: 220,
        y: 690,
        standAt: { x: 340, y: 720 },
        sticker: 'fir-tree',
        surprise: [{ art: 'fir-tree', x: 640, y: 450, scale: 0.26 }],
      },
      {
        id: 'count',
        kind: 'count',
        x: 540,
        y: 660,
        standAt: { x: 420, y: 720 },
        sticker: 'ornament',
        surprise: [{ art: 'present', x: 600, y: 470, scale: 0.6 }],
      },
      {
        id: 'presents',
        kind: 'presents',
        x: 720,
        y: 540,
        standAt: { x: 720, y: 750 },
        sticker: 'present',
        surprise: [
          { art: 'present', x: 1000, y: 480, scale: 0.7 },
          { art: 'present', x: 1100, y: 490, scale: 0.55 },
        ],
      },
      {
        id: 'maze',
        kind: 'maze',
        x: 900,
        y: 650,
        standAt: { x: 780, y: 720 },
        sticker: 'sled',
        surprise: [{ art: 'snowman', x: 820, y: 470, scale: 0.8 }],
      },
      {
        id: 'coloring',
        kind: 'coloring',
        x: 1040,
        y: 560,
        standAt: { x: 1010, y: 755 },
        sticker: 'snowman',
        surprise: [{ art: 'snowman', x: 230, y: 470, scale: 0.65 }],
      },
    ],
    arriveLine: 'christmas.arrive',
    starLine: 'christmas.star',
    againLine: 'christmas.again',
    allDoneLine: 'christmas.all',
    zones: [
      {
        // Zone 2. Spots stay clear of the back sign (bottom left) where Nubbin walks in.
        id: 'gingerbread-lane',
        sky: Palette.winterSky,
        ground: Palette.snow,
        hill: Palette.snowShade,
        snow: true,
        props: [
          { art: 'gingerbread-house', x: 290, y: 470, scale: 0.9 },
          { art: 'lamp-post', x: 560, y: 470, scale: 0.8 },
          { art: 'gingerbread-house', x: 840, y: 465, scale: 0.75 },
          { art: 'fir-tree', x: 1070, y: 470, scale: 0.3 },
        ],
        activities: [
          {
            id: 'ornament-hunt',
            kind: 'ornament-hunt',
            x: 470,
            y: 640,
            standAt: { x: 370, y: 720 },
            sticker: 'ornament-basket',
            surprise: [{ art: 'fir-tree', x: 700, y: 455, scale: 0.26 }],
          },
          {
            id: 'wreath-walk',
            kind: 'wreath-walk',
            x: 820,
            y: 620,
            standAt: { x: 710, y: 710 },
            sticker: 'wreath',
            surprise: [{ art: 'wreath', x: 290, y: 400, scale: 0.4 }],
          },
          {
            // BD-01, story K2 (plan 5.5).
            id: 'trim-the-tree',
            kind: 'trim-tree',
            x: 250,
            y: 530,
            // Nubbin stands below the star, never over it (a tap on Nubbin is not a tap on the star).
            standAt: { x: 250, y: 740 },
            sticker: 'big-tree',
            surprise: [{ art: 'fir-tree', x: 1000, y: 455, scale: 0.24 }],
          },
          {
            // BD-02.
            id: 'gingerbread-house',
            kind: 'gingerbread',
            x: 1010,
            y: 530,
            standAt: { x: 1010, y: 740 },
            sticker: 'gingerbread-house',
            surprise: [{ art: 'gingerbread-house', x: 560, y: 460, scale: 0.5 }],
          },
        ],
        arriveLine: 'christmas.zone.gingerbread-lane',
      },
      {
        // Zone 3 (story K2, plan 5.5): the snow friend (BD-08) and the sticker scene (BD-05).
        // The same spot layout as Gingerbread Lane, clear of the back sign and of Nubbin.
        id: 'snow-yard',
        sky: Palette.winterSky,
        ground: Palette.snow,
        hill: Palette.snowShade,
        snow: true,
        props: [
          { art: 'fir-tree', x: 150, y: 470, scale: 0.3 },
          { art: 'snowman', x: 640, y: 470, scale: 0.7 },
          { art: 'fence', x: 960, y: 470, scale: 0.8 },
        ],
        activities: [
          {
            // BD-08.
            id: 'snow-friend',
            kind: 'snow-friend',
            x: 470,
            y: 640,
            standAt: { x: 370, y: 720 },
            sticker: 'snow-friend',
            surprise: [{ art: 'snowman', x: 330, y: 465, scale: 0.5 }],
          },
          {
            // BD-05.
            id: 'sticker-scene',
            kind: 'sticker-scene',
            x: 820,
            y: 620,
            standAt: { x: 710, y: 710 },
            sticker: 'scene-frame',
            surprise: [{ art: 'present', x: 1080, y: 470, scale: 0.6 }],
          },
        ],
        arriveLine: 'christmas.zone.snow-yard',
      },
    ],
  },
  {
    // Hanukkah: facts and sources in docs/sources.md. A night sky, because the candles are lit after dark.
    id: 'hanukkah',
    sky: Palette.night,
    ground: Palette.lilac,
    hill: Palette.nightHigh,
    night: true,
    door: Palette.gold,
    props: [
      { art: 'bush', x: 1060, y: 466 },
      { art: 'bush', x: 430, y: 462, scale: 0.8 },
      { art: 'gelt', x: 640, y: 790, scale: 0.8 },
    ],
    // Nubbin starts at about (390, 640): no star sits behind Nubbin, so the first tap always reaches it.
    activities: [
      {
        id: 'menorah',
        kind: 'menorah',
        x: 590,
        y: 470,
        standAt: { x: 490, y: 620 },
        sticker: 'menorah-lit',
        surprise: [{ art: 'menorah-lit', x: 200, y: 470, scale: 0.9 }],
      },
      {
        id: 'dreidel',
        kind: 'dreidel',
        x: 420,
        y: 750,
        standAt: { x: 520, y: 740 },
        sticker: 'dreidel',
        surprise: [
          { art: 'dreidel', x: 290, y: 770, scale: 0.4 },
          { art: 'gelt', x: 240, y: 778, scale: 0.7 },
          { art: 'gelt', x: 335, y: 782, scale: 0.6 },
        ],
      },
      {
        id: 'latkes',
        kind: 'latkes',
        x: 810,
        y: 520,
        standAt: { x: 710, y: 640 },
        sticker: 'latke-plate',
        surprise: [{ art: 'latke-plate', x: 900, y: 470, scale: 0.9 }],
      },
      {
        id: 'coloring',
        kind: 'hanukkah-coloring',
        x: 1010,
        y: 660,
        standAt: { x: 910, y: 730 },
        sticker: 'crayon',
        // Kept clear of the arrow sign in the bottom right corner (zone path).
        surprise: [
          { art: 'gelt', x: 990, y: 790 },
          { art: 'gelt', x: 880, y: 795, scale: 0.8 },
        ],
      },
    ],
    arriveLine: 'hanukkah.arrive',
    starLine: 'hanukkah.star',
    againLine: 'hanukkah.again',
    allDoneLine: 'hanukkah.all',
    zones: [
      {
        id: 'window-street',
        sky: Palette.night,
        ground: Palette.lilac,
        hill: Palette.nightHigh,
        night: true,
        props: [
          { art: 'window-house', x: 290, y: 470, scale: 0.85 },
          { art: 'lamp-post', x: 580, y: 470, scale: 0.8 },
          { art: 'window-house', x: 860, y: 466, scale: 0.7 },
        ],
        activities: [
          {
            id: 'gelt-hunt',
            kind: 'gelt-hunt',
            x: 470,
            y: 650,
            standAt: { x: 370, y: 720 },
            sticker: 'pouch',
            surprise: [
              { art: 'pouch', x: 680, y: 470, scale: 0.5 },
              { art: 'gelt', x: 740, y: 470, scale: 0.6 },
            ],
          },
          {
            id: 'dreidel-letters',
            kind: 'dreidel-letters',
            x: 820,
            y: 620,
            standAt: { x: 710, y: 710 },
            sticker: 'dreidel-letters',
            surprise: [{ art: 'dreidel', x: 1060, y: 470, scale: 0.35 }],
          },
          {
            // BD-03, story K2 (plan 5.5).
            id: 'window',
            kind: 'hanukkah-window',
            x: 250,
            y: 530,
            standAt: { x: 250, y: 740 },
            sticker: 'window',
            surprise: [{ art: 'menorah-lit', x: 430, y: 470, scale: 0.45 }],
          },
        ],
        arriveLine: 'hanukkah.zone.window-street',
      },
    ],
  },
  {
    id: 'kwanzaa',
    sky: Palette.harvestSky,
    ground: Palette.earth,
    hill: Palette.earthDark,
    door: Palette.kwanzaaGreen,
    props: [
      { art: 'tree', x: 1070, y: 465, scale: 0.8 },
      { art: 'bush', x: 470, y: 465, scale: 0.8 },
      { art: 'mkeka', x: 300, y: 470, scale: 0.7 },
    ],
    activities: [
      {
        id: 'kinara',
        kind: 'kinara',
        x: 240,
        y: 670,
        standAt: { x: 360, y: 720 },
        sticker: 'kinara',
        surprise: [{ art: 'kinara', x: 300, y: 440, scale: 0.4 }],
      },
      {
        id: 'harvest',
        kind: 'harvest',
        x: 520,
        y: 640,
        standAt: { x: 420, y: 720 },
        sticker: 'basket',
        surprise: [
          { art: 'basket', x: 620, y: 470, scale: 0.6 },
          { art: 'corn', x: 700, y: 465, scale: 0.45 },
        ],
      },
      {
        id: 'pattern',
        kind: 'pattern',
        x: 780,
        y: 560,
        standAt: { x: 660, y: 650 },
        sticker: 'mkeka',
        surprise: [{ art: 'mkeka', x: 880, y: 475, scale: 0.6 }],
      },
      {
        id: 'coloring',
        kind: 'coloring',
        x: 1000,
        y: 650,
        standAt: { x: 880, y: 720 },
        sticker: 'unity-cup',
        surprise: [{ art: 'corn', x: 980, y: 465, scale: 0.45 }],
      },
    ],
    arriveLine: 'kwanzaa.arrive',
    starLine: 'kwanzaa.star',
    againLine: 'kwanzaa.again',
    allDoneLine: 'kwanzaa.all',
    zones: [
      {
        id: 'harvest-yard',
        sky: Palette.harvestSky,
        ground: Palette.earth,
        hill: Palette.earthDark,
        props: [
          { art: 'fence', x: 280, y: 470, scale: 0.9 },
          { art: 'tree', x: 560, y: 465, scale: 0.7 },
          { art: 'fence', x: 860, y: 470, scale: 0.9 },
          { art: 'basket', x: 1070, y: 470, scale: 0.6 },
        ],
        activities: [
          {
            id: 'harvest-walk',
            kind: 'harvest-walk',
            x: 470,
            y: 640,
            standAt: { x: 370, y: 720 },
            sticker: 'mazao',
            surprise: [
              { art: 'carrot', x: 700, y: 468, scale: 0.5 },
              { art: 'apple', x: 750, y: 468, scale: 0.5 },
              { art: 'wheat', x: 800, y: 468, scale: 0.5 },
            ],
          },
          {
            id: 'corn-for-each',
            kind: 'corn-for-each',
            x: 820,
            y: 620,
            standAt: { x: 710, y: 710 },
            sticker: 'muhindi',
            surprise: [
              { art: 'mkeka', x: 420, y: 470, scale: 0.5 },
              { art: 'corn', x: 420, y: 452, scale: 0.35 },
            ],
          },
          {
            // BD-04, story K2 (plan 5.5).
            id: 'table',
            kind: 'kwanzaa-table',
            x: 1010,
            y: 530,
            standAt: { x: 1010, y: 740 },
            sticker: 'kwanzaa-table',
            surprise: [{ art: 'kinara', x: 200, y: 440, scale: 0.35 }],
          },
        ],
        arriveLine: 'kwanzaa.zone.harvest-yard',
      },
    ],
  },
  // Whisper Woods and Shell Shore: their finds (story K14) and learning walks (K15).
  {
    id: 'woods',
    sky: Palette.sky,
    ground: Palette.grassDark,
    hill: Palette.leafDark,
    door: Palette.leafDark,
    props: [
      { art: 'tree', x: 120, y: 470, scale: 0.85 },
      { art: 'tree', x: 300, y: 460, scale: 0.7 },
      { art: 'bush', x: 760, y: 468, scale: 0.8 },
      { art: 'tree', x: 1060, y: 470, scale: 0.9 },
      { art: 'flower', x: 250, y: 790, scale: 0.8 },
      { art: 'flower', x: 980, y: 780 },
    ],
    activities: [
      {
        // CO-11.
        id: 'leaf-sort',
        kind: 'leaf-sort',
        x: 560,
        y: 600,
        standAt: { x: 460, y: 700 },
        sticker: 'leaf-basket',
        surprise: [
          { art: 'bush', x: 520, y: 470, scale: 0.6 },
          { art: 'flower', x: 600, y: 470, scale: 0.6 },
        ],
      },
      {
        // CO-09.
        id: 'letter-leaves',
        kind: 'letter-leaves',
        x: 272,
        y: 560,
        standAt: { x: 372, y: 660 },
        sticker: 'letter-leaf',
        surprise: [{ art: 'tree', x: 420, y: 465, scale: 0.55 }],
      },
      {
        // CO-16.
        id: 'first-sound-hunt',
        kind: 'first-sound-hunt',
        x: 370,
        y: 720,
        standAt: { x: 260, y: 750 },
        sticker: 'sound-basket',
        surprise: [{ art: 'basket', x: 880, y: 470, scale: 0.45 }],
      },
      {
        // CO-14.
        id: 'shape-walk',
        kind: 'shape-walk',
        x: 820,
        y: 560,
        standAt: { x: 710, y: 660 },
        sticker: 'shape-sign',
        surprise: [{ art: 'flower', x: 660, y: 470, scale: 0.6 }],
      },
      {
        // CO-19.
        id: 'season-sort',
        kind: 'season-sort',
        x: 960,
        y: 700,
        standAt: { x: 850, y: 750 },
        sticker: 'season-tree',
        surprise: [{ art: 'apple', x: 960, y: 470, scale: 0.6 }],
      },
    ],
    arriveLine: 'woods.arrive',
    starLine: 'woods.star',
    againLine: 'woods.again',
    allDoneLine: 'woods.all',
    zones: [
      {
        id: 'firefly-glen',
        sky: Palette.night,
        ground: Palette.leafDark,
        hill: Palette.nightHigh,
        night: true,
        props: [
          { art: 'tree', x: 180, y: 470, scale: 0.8 },
          { art: 'bush', x: 420, y: 468, scale: 0.7 },
          { art: 'tree', x: 900, y: 465, scale: 0.75 },
          { art: 'bush', x: 1080, y: 470, scale: 0.8 },
        ],
        activities: [
          {
            // CO-10.
            id: 'firefly-numbers',
            kind: 'firefly-numbers',
            x: 600,
            y: 600,
            standAt: { x: 490, y: 700 },
            sticker: 'firefly-jar',
            surprise: [{ art: 'flower', x: 700, y: 470, scale: 0.6 }],
          },
          {
            // CO-17.
            id: 'scavenger-list',
            kind: 'scavenger-list',
            x: 330,
            y: 620,
            standAt: { x: 220, y: 720 },
            sticker: 'checklist',
            surprise: [{ art: 'pinecone', x: 300, y: 470, scale: 0.6 }],
          },
        ],
        arriveLine: 'woods.zone.firefly-glen',
      },
    ],
  },
  {
    id: 'shore',
    sky: Palette.skyHigh,
    ground: Palette.applesauce,
    hill: Palette.blue,
    door: Palette.potato,
    props: [
      { art: 'dock', x: 900, y: 480, scale: 0.8 },
      { art: 'shell', x: 160, y: 790 },
      { art: 'shell', x: 620, y: 795, scale: 0.8 },
      { art: 'shell', x: 1090, y: 790, scale: 0.9 },
    ],
    activities: [
      {
        // CO-12.
        id: 'shell-sort',
        kind: 'shell-sort',
        x: 470,
        y: 640,
        standAt: { x: 370, y: 720 },
        sticker: 'shell',
        surprise: [
          { art: 'shell', x: 260, y: 470, scale: 0.7 },
          { art: 'shell', x: 330, y: 470, scale: 0.5 },
        ],
      },
      {
        // CO-18.
        id: 'color-hunt',
        kind: 'color-hunt',
        x: 820,
        y: 620,
        standAt: { x: 710, y: 710 },
        sticker: 'color-bucket',
        surprise: [{ art: 'basket', x: 640, y: 470, scale: 0.5 }],
      },
      {
        // CO-15.
        id: 'rhyme-basket',
        kind: 'rhyme-basket',
        x: 272,
        y: 540,
        standAt: { x: 372, y: 640 },
        sticker: 'rhyme-basket',
        surprise: [{ art: 'basket', x: 120, y: 470, scale: 0.5 }],
      },
    ],
    arriveLine: 'shore.arrive',
    starLine: 'shore.star',
    againLine: 'shore.again',
    allDoneLine: 'shore.all',
    zones: [
      {
        id: 'tide-rocks',
        sky: Palette.skyHigh,
        ground: Palette.silver,
        hill: Palette.blue,
        props: [
          { art: 'rock-pool', x: 260, y: 480, scale: 0.8 },
          { art: 'rock-pool', x: 1000, y: 480, scale: 0.7 },
          { art: 'shell', x: 1100, y: 790, scale: 0.8 },
        ],
        activities: [
          {
            // CO-13.
            id: 'tide-pool-count',
            kind: 'tide-pool-count',
            x: 600,
            y: 600,
            standAt: { x: 490, y: 700 },
            sticker: 'field-book',
            surprise: [{ art: 'rock-pool', x: 640, y: 480, scale: 0.5 }],
          },
          {
            // CO-20.
            id: 'treasure-map',
            kind: 'treasure-map',
            x: 880,
            y: 650,
            standAt: { x: 770, y: 740 },
            sticker: 'treasure-chest',
            surprise: [{ art: 'shell', x: 820, y: 480, scale: 0.6 }],
          },
        ],
        arriveLine: 'shore.zone.tide-rocks',
      },
    ],
  },
];

export interface StickerSlot {
  worldId: string;
  activityId: string;
  art: StickerArt;
}

/** Every sticker the book has room for: one per activity, world by world. */
export function stickerSlots(worlds: readonly WorldDef[] = WORLDS): StickerSlot[] {
  return worlds.flatMap((w) => allActivities(w).map((a) => ({ worldId: w.id, activityId: a.id, art: a.sticker })));
}

export { gameAskLine, gameDoLine, gameNameLine } from './gameList';

/** The picture of a game, from the one list of games (content/lines/games.json); the tests hold it equal to the sticker its spot gives. (A game with no spot in a world, the hub's season tree, names its own picture when it opens.) */
export function gameArt(worldId: string, activityId: string): StickerArt | undefined {
  const world = findWorld(worldId);
  const kind = world && allActivities(world).find((a) => a.id === activityId)?.kind;
  return kind ? gamePicture(kind, worldId) : undefined;
}

/**
 * What a spot's round sign shows: the game's picture, and the icon family of
 * its game kind badged on the sign (none for a spot with no game). Every sign
 * is drawn from this (src/scenes/spotSign.ts), so a sign cannot wear another
 * kind's badge.
 */
export interface SignLook {
  picture: StickerArt;
  family?: KindFamily;
}

export function signLook(worldId: string, spot: ActivitySpot): SignLook {
  return { picture: gameArt(worldId, spot.id) ?? spot.sticker, family: spot.kind && gameFamily(spot.kind) };
}

/**
 * The Dress-up House (PANT-2141). Not a learning world: no games, no stars, no
 * hub door. It exists so the lantern room can open through the same door as a
 * world and the guide can walk back out. Friends are not here yet.
 */
export const DRESS_UP_WORLD: WorldDef = {
  id: 'house',
  sky: Palette.sky,
  ground: Palette.wood,
  door: Palette.wood,
  props: [],
  activities: [],
  arriveLine: 'lantern.house.arrive',
  starLine: 'lantern.stay',
  againLine: 'lantern.stay',
  allDoneLine: 'lantern.stay',
};

export function findWorld(id: string): WorldDef | undefined {
  return WORLDS.find((w) => w.id === id) ?? (id === DRESS_UP_WORLD.id ? DRESS_UP_WORLD : undefined);
}
