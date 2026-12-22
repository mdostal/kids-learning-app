/**
 * Pure curriculum progression DAG & telemetry classifier for Ramble Hollow's
 * Adaptive Learning Mode (Option B).
 *
 * Zero Phaser / DOM imports. Classifies all playable spots in WORLDS into:
 * - Telemetry tier: 'assessable' | 'hybrid' | 'breather'
 * - Subject bucket: 'read' | 'math' | 'write' | 'explore' | 'play' | 'holidays'
 * - Developmental rung (0..5) for Reading, Math, and Writing spirals
 * - Band -> starting rung mapping (fixing Band C/D/E flattening)
 * - 6 parent-friendly Learning Trail presets
 */

import { gameKind, gameName, gameSkills, type GameKind } from './gameList';
import { activityKey, type Style } from './progress';
import type { Band } from './skills';
import { allActivities, WORLDS, type ActivityKind } from './worlds';

export type TelemetryTier = 'assessable' | 'hybrid' | 'breather';

export type LearningSubject = 'read' | 'math' | 'write' | 'explore' | 'play' | 'holidays';

export type LearningPresetId =
  | 'auto-mix'
  | 'read-math'
  | 'letters-numbers'
  | 'read-only'
  | 'math-only'
  | 'write-only';

export interface LearningPreset {
  readonly id: LearningPresetId;
  readonly icon: string;
  readonly label: string;
  readonly description: string;
  readonly subjects: readonly LearningSubject[];
  /** Target share per subject (used for cross-subject catch-up weighting). */
  readonly weights: Readonly<Partial<Record<LearningSubject, number>>>;
  /** Optional restriction to specific GameKinds (used by 'letters-numbers'). */
  readonly allowedKinds?: readonly GameKind[];
}

export const LEARNING_PRESETS: readonly LearningPreset[] = [
  {
    id: 'auto-mix',
    icon: '✨',
    label: 'Auto-Mix',
    description: 'Balanced Reading, Math & gentle Writing spiral',
    subjects: ['read', 'math', 'write'],
    weights: { read: 0.5, math: 0.35, write: 0.15 },
  },
  {
    id: 'read-math',
    icon: '📖',
    label: 'Reading & Math',
    description: '60% Reading spiral + 40% Math spiral',
    subjects: ['read', 'math'],
    weights: { read: 0.6, math: 0.4 },
  },
  {
    id: 'letters-numbers',
    icon: '🔤',
    label: 'Letters & Numbers',
    description: 'Early letter sounds, letter recognition & counting 1–10',
    subjects: ['read', 'math'],
    weights: { read: 0.55, math: 0.45 },
    allowedKinds: ['letters', 'phonics', 'count', 'numbers'],
  },
  {
    id: 'read-only',
    icon: '📚',
    label: 'Reading Only',
    description: 'Phonemes → Blending → Words → Sentences',
    subjects: ['read'],
    weights: { read: 1 },
  },
  {
    id: 'math-only',
    icon: '🔢',
    label: 'Math Only',
    description: 'Counting → Ten-Frames → Adding & Applied Math',
    subjects: ['math'],
    weights: { math: 1 },
  },
  {
    id: 'write-only',
    icon: '✏️',
    label: 'Writing Only',
    description: 'Warm-up strokes → Letters → Words',
    subjects: ['write'],
    weights: { write: 1 },
  },
];

export function findPreset(id: string): LearningPreset {
  return LEARNING_PRESETS.find((p) => p.id === id) ?? LEARNING_PRESETS[0]!;
}

/** Pure open-ended / zero-fail payoffs: never scored; used as calming breathers or earned breaks. */
const BREATHER_KINDS = new Set<ActivityKind>([
  'calm-coloring',
  'free-draw',
  'breathing',
  'coloring',
  'hanukkah-coloring',
  'sticker-scene',
  'snow-friend',
  'hush-song',
  'season-tree',
]);

/** Hybrid creative-at-L1 / applied-transfer-at-L2+ activities. */
const HYBRID_KINDS = new Set<ActivityKind>([
  'pattern-quilt',
  'build-house',
  'my-room',
  'xylophone',
  'rhythm',
  'greeting-card',
  'trim-tree',
  'gingerbread',
  'hanukkah-window',
  'kwanzaa-table',
  'decorate',
]);

/** Reading developmental rungs (R0..R5) matching the Reading Spiral in the CBA plan. */
const READ_RUNG: Partial<Record<ActivityKind, number>> = {
  // R0: Phonological warm-up & letter shapes
  'hush-song': 0,
  'syllable-clap': 0,
  'rhyme-time': 0,
  'rhyme-basket': 0,
  'find-letter': 0,
  'letter-pairs': 0,
  'letter-leaves': 0,
  'letter-dice': 0,
  'letter-wheel': 0,
  // R1: SATPIN & letter-sound correspondence
  'sound-bench': 1,
  'letter-sounds': 1,
  'first-sound': 1,
  'first-sound-hunt': 1,
  // R2: Blending & CVC words
  'slide-sled': 2,
  'blend-it': 2,
  'read-reveal': 2,
  'picture-word': 2,
  'missing-letter': 2,
  'letter-tiles': 2,
  'spin-blocks': 2,
  'word-family': 2,
  // R3: Complete A-Z, sight words & spelling
  'abc-train': 3,
  'sight-pop': 3,
  'sight-memory': 3,
  'spelling-bee': 3,
  // R4: Blends & compound words
  'compound-words': 4,
  // R5: Sentences
  'sentence-builder': 5,
};

/** Math developmental rungs (M0..M4) matching the Math Spiral in the CBA plan. */
const MATH_RUNG: Partial<Record<ActivityKind, number>> = {
  // M0: Attributes, sorting & 1-to-1
  'color-hunt': 0,
  'shell-sort': 0,
  'leaf-sort': 0,
  'corn-for-each': 0,
  'count-tap': 0,
  'quick-look': 0,
  'count': 0,
  // M1: Cardinality & numerals 1-10
  'tide-pool-count': 1,
  'match-amount': 1,
  'ten-frame': 1,
  'more-or-less': 1,
  'harvest': 1,
  'menorah': 1,
  'kinara': 1,
  // M2: Order 1-20, shapes & patterns
  'firefly-numbers': 2,
  'dot-to-dot': 2,
  'missing-number': 2,
  'order-numbers': 2,
  'hungry-fish': 2,
  'shape-hunt': 2,
  'shape-sort': 2,
  'shape-walk': 2,
  'patterns': 2,
  'pattern': 2,
  'pattern-quilt': 2,
  // M3: Addition, subtraction & number bonds
  'make-ten': 3,
  'hop-in': 3,
  'fly-away': 3,
  'number-line': 3,
  // M4: Skip count, money & measurement
  'skip-count': 4,
  'coins': 4,
  'shop-change': 4,
  'measure': 4,
  'balance': 4,
};

/** Writing developmental rungs (W0..W4). */
const WRITE_RUNG: Partial<Record<ActivityKind, number>> = {
  'warm-up-lines': 0,
  'trace-shapes': 0,
  'print-upper-lines': 1,
  'print-upper-slants': 1,
  'print-upper-curves': 1,
  'trace-numbers': 1,
  'my-name': 1,
  'print-lower-c': 2,
  'print-lower-down': 2,
  'print-lower-humps': 2,
  'print-lower-rest': 2,
  'letter-partners': 2,
  'free-letters': 3,
  'write-words': 3,
  'greeting-card': 3,
  'cursive-warm-up': 4,
  'cursive-lower-1': 4,
  'cursive-lower-2': 4,
  'cursive-upper': 4,
  'cursive-joins': 4,
};

const CURSIVE_KINDS = new Set<ActivityKind>(['cursive-warm-up', 'cursive-lower-1', 'cursive-lower-2', 'cursive-upper', 'cursive-joins']);

/** Map age/ability Band to DAG starting rung (fixes Band C/D/E flattening). */
export function bandStartingRung(band: Band): number {
  switch (band) {
    case 'a':
      return 0;
    case 'b':
      return 1;
    case 'c':
      return 2;
    case 'd':
      return 3;
    case 'e':
      return 4;
  }
}

export interface LearningNode {
  readonly key: string;
  readonly worldId: string;
  readonly activityId: string;
  readonly kind: ActivityKind;
  readonly gameKind: GameKind;
  readonly name: string;
  readonly skills: readonly string[];
  readonly subject: LearningSubject;
  readonly tier: TelemetryTier;
  readonly rung: number;
  readonly isCursive: boolean;
  /** Typical duration estimate in ms (used for session-end fit). */
  readonly estDurationMs: number;
}

function classifySubject(worldId: string, kind: ActivityKind, gk: GameKind): LearningSubject {
  // Explicit metadata correction: look-find is visual exploration, not reading
  if (kind === 'look-find') return 'explore';
  if (worldId === 'christmas' || worldId === 'hanukkah' || worldId === 'kwanzaa') return 'holidays';
  if (worldId === 'writing' || gk === 'trace') return 'write';
  if (gk === 'letters' || gk === 'phonics' || gk === 'spell' || gk === 'read') return 'read';
  if (gk === 'count' || gk === 'numbers' || gk === 'add' || gk === 'money' || gk === 'measure' || gk === 'shapes' || gk === 'patterns' || gk === 'sort') return 'math';
  if (gk === 'hunt') return 'explore';
  return 'play';
}

function classifyRung(subject: LearningSubject, kind: ActivityKind): number {
  if (subject === 'read') return READ_RUNG[kind] ?? 1;
  if (subject === 'math') return MATH_RUNG[kind] ?? 1;
  if (subject === 'write') return WRITE_RUNG[kind] ?? 1;
  return 0;
}

function estimateDurationMs(tier: TelemetryTier, gk: GameKind): number {
  if (tier === 'breather') return 60_000;
  if (gk === 'trace' || gk === 'build' || gk === 'puzzle') return 110_000;
  if (gk === 'read' || gk === 'spell') return 95_000;
  return 75_000;
}

let cachedCatalog: readonly LearningNode[] | null = null;

/** Build and cache the complete LearningNode catalog from all playable spots in WORLDS. */
export function learningCatalog(): readonly LearningNode[] {
  if (cachedCatalog) return cachedCatalog;
  const nodes: LearningNode[] = [];
  const seen = new Set<string>();
  for (const world of WORLDS) {
    for (const spot of allActivities(world)) {
      if (!spot.kind) continue;
      const key = activityKey(world.id, spot.id);
      if (seen.has(key)) continue;
      seen.add(key);
      const gk = gameKind(spot.kind);
      const subject = classifySubject(world.id, spot.kind, gk);
      const tier: TelemetryTier = BREATHER_KINDS.has(spot.kind)
        ? 'breather'
        : HYBRID_KINDS.has(spot.kind)
          ? 'hybrid'
          : 'assessable';
      nodes.push({
        key,
        worldId: world.id,
        activityId: spot.id,
        kind: spot.kind,
        gameKind: gk,
        name: gameName(spot.kind),
        skills: gameSkills(spot.kind),
        subject,
        tier,
        rung: classifyRung(subject, spot.kind),
        isCursive: CURSIVE_KINDS.has(spot.kind),
        estDurationMs: estimateDurationMs(tier, gk),
      });
    }
  }
  cachedCatalog = nodes;
  return nodes;
}

export function findLearningNode(key: string): LearningNode | undefined {
  return learningCatalog().find((n) => n.key === key);
}

/** Check whether a node belongs to a given Learning Preset (respecting print vs. cursive). */
export function isEligibleForPreset(node: LearningNode, preset: LearningPreset, childStyle: Style): boolean {
  if (node.isCursive && childStyle !== 'cursive') return false;
  if (!preset.subjects.includes(node.subject)) return false;
  if (preset.allowedKinds && !preset.allowedKinds.includes(node.gameKind)) return false;
  return true;
}

/** Calming / zero-fail breathers available during frustration recovery. */
export function breatherNodes(): readonly LearningNode[] {
  const preferred = new Set<ActivityKind>(['calm-coloring', 'breathing', 'xylophone', 'free-draw', 'hush-song']);
  const all = learningCatalog().filter((n) => preferred.has(n.kind));
  return all.length > 0 ? all : learningCatalog().filter((n) => n.tier === 'breather');
}
