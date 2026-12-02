/**
 * The six holiday finds (plan 5.4, CO-01 to CO-06, story K1): what lies in
 * the field and what the baskets want, level by level. Easy starts at L1 and
 * Hard at the last level (plan section 1); the levels in between are there
 * for the adapting difficulty that comes with K4.
 */

import type { Mode } from '../../progress';
import { randInt, shuffle, XMAS_COLORS, type Rng, type XmasColor } from '../rules';
import type { CollectSetup, FindSetup } from './collect';

/** The level a mode starts at (0-based): Easy the first, Hard the last. */
export function startLevel(mode: Mode, levels: number): number {
  return mode === 'easy' ? 0 : levels - 1;
}

const many = <K extends string>(n: number, f: FindSetup<K>): FindSetup<K>[] => Array.from({ length: n }, () => ({ ...f }));

// CO-01 Ornament hunt: collect the color the basket shows.
export const ORNAMENT_LEVELS = [
  { colors: 1, need: [5, 5], spare: 0, others: 2 },
  { colors: 2, need: [4, 4], spare: 0, others: 2 },
  // "3 red, 4 blue": one spare of each color, so the child has to stop at the number.
  { colors: 2, need: [3, 4], spare: 1, others: 1 },
] as const;

export function ornamentHunt(level: number, rng: Rng): CollectSetup<XmasColor> {
  const l = ORNAMENT_LEVELS[level];
  const colors = shuffle(rng, XMAS_COLORS);
  const [want, other] = [colors.slice(0, l.colors), colors.slice(l.colors)];
  const bins = want.map((kind, i) => ({ kind, need: l.need[i] }));
  const finds = [...bins.flatMap((b) => many(b.need + l.spare, { kind: b.kind })), ...Array.from({ length: l.others }, (_, i) => ({ kind: other[i % other.length] }))];
  return { style: 'in-turn', bins, finds };
}

// CO-02 Wreath walk: count pinecones (then holly) for the wreath.
export type WreathPart = 'pinecone' | 'holly';
export const WREATH_LEVELS = [
  { pinecones: 4, holly: 0, pairs: false },
  { pinecones: 6, holly: 3, pairs: false },
  // "Collect 10, in twos": the pinecones lie in pairs.
  { pinecones: 10, holly: 0, pairs: true },
] as const;

export function wreathWalk(level: number): CollectSetup<WreathPart> {
  const l = WREATH_LEVELS[level];
  const bins: { kind: WreathPart; need: number }[] = [{ kind: 'pinecone', need: l.pinecones }];
  if (l.holly) bins.push({ kind: 'holly', need: l.holly });
  const cones = l.pairs ? many<WreathPart>(l.pinecones / 2, { kind: 'pinecone', value: 2 }) : many<WreathPart>(l.pinecones, { kind: 'pinecone' });
  return { style: 'in-turn', bins, finds: [...cones, ...many<WreathPart>(l.holly, { kind: 'holly' })] };
}

// CO-03 Gelt hunt: find the chocolate coins and count them into the pouch. A dreidel or two is in the way.
export type GeltFind = 'gelt' | 'dreidel';
export const GELT_LEVELS = [
  { coins: 5, peek: 0, dreidels: 1 },
  { coins: 8, peek: 3, dreidels: 2 },
  { coins: 12, peek: 5, dreidels: 2 },
] as const;

export function geltHunt(level: number): CollectSetup<GeltFind> {
  const l = GELT_LEVELS[level];
  const coins = Array.from({ length: l.coins }, (_, i): FindSetup<GeltFind> => ({ kind: 'gelt', peek: i < l.peek }));
  return { style: 'in-turn', bins: [{ kind: 'gelt', need: l.coins }], finds: [...coins, ...many<GeltFind>(l.dreidels, { kind: 'dreidel' })] };
}

// CO-04 Dreidel letter hunt: find the letter Nubbin names and put it on its side of the dreidel.
export const DREIDEL_LETTERS = ['nun', 'gimel', 'hei', 'shin'] as const;
export type DreidelLetter = (typeof DREIDEL_LETTERS)[number];
export const LETTER_LEVELS = [
  // L1: the dreidel side shows the letter to match. L2: by name only. L3: in the game's order, with what each one means.
  { show: true, inOrder: false, means: false },
  { show: false, inOrder: false, means: false },
  { show: false, inOrder: true, means: true },
] as const;

export function dreidelLetters(level: number, rng: Rng): CollectSetup<DreidelLetter> {
  const l = LETTER_LEVELS[level];
  const order = l.inOrder ? [...DREIDEL_LETTERS] : shuffle(rng, DREIDEL_LETTERS);
  return { style: 'in-turn', bins: order.map((kind) => ({ kind, need: 1 })), finds: DREIDEL_LETTERS.map((kind) => ({ kind })) };
}

// CO-05 Harvest walk: collect the mazao, sorted by kind.
export type Produce = 'fruit' | 'vegetable' | 'grain';
/** How many pictures each kind has (fruit: apple, banana; vegetable: carrot, greens; grain: wheat). */
export const PRODUCE_LOOKS: Record<Produce, number> = { fruit: 2, vegetable: 2, grain: 1 };
export const HARVEST_WALK_LEVELS = [
  // L1: one basket (fruit), with a couple of vegetables that don't go in it.
  { kinds: ['fruit'], each: 5, others: 2 },
  { kinds: ['fruit', 'vegetable'], each: 4, others: 0 },
  { kinds: ['fruit', 'vegetable', 'grain'], each: 3, others: 0 },
] as const;

export function harvestWalk(level: number): CollectSetup<Produce> {
  const l = HARVEST_WALK_LEVELS[level];
  const produce = (kind: Produce, n: number) => Array.from({ length: n }, (_, i): FindSetup<Produce> => ({ kind, look: i % PRODUCE_LOOKS[kind] }));
  const finds = [...l.kinds.flatMap((k) => produce(k, l.each)), ...produce('vegetable', l.others)];
  return { style: l.kinds.length === 1 ? 'in-turn' : 'sort', bins: l.kinds.map((kind) => ({ kind, need: l.each })), finds };
}

// CO-06 Corn for each child: one ear of corn (muhindi) for each child in the family.
export type CornFind = 'corn' | 'fruit';
export const CORN_LEVELS = [
  { min: 2, max: 3, hide: false },
  { min: 4, max: 6, hide: false },
  // The family picture hides after a look (it can be peeked at again).
  { min: 4, max: 6, hide: true },
] as const;

/** The family for one round: how many children, and the extra corn and fruit lying about. */
export function cornForEach(level: number, rng: Rng): CollectSetup<CornFind> & { children: number; hide: boolean } {
  const l = CORN_LEVELS[level];
  const children = randInt(rng, l.min, l.max);
  return {
    style: 'in-turn',
    bins: [{ kind: 'corn', need: children }],
    finds: [...many<CornFind>(children + 2, { kind: 'corn' }), ...many<CornFind>(2, { kind: 'fruit' })],
    children,
    hide: l.hide,
  };
}
